const paperList = document.querySelector('#paper-list');
const papersToggle = document.querySelector('#papers-toggle');
const DEFAULT_VISIBLE_COUNT = 5;
const LOAD_MORE_COUNT = 5;
let allPublications = [];
let defaultNoteMarker = '◆';
const escapeHTML = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
let authorHighlightEnabled = true;
let authorHighlightNames = [];
let visiblePaperCount = DEFAULT_VISIBLE_COUNT;
let papersAnimating = false;
const formatMarked = (text) => String(text ?? '').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*]+?)\*(?!\*)/g, '$1<em>$2</em>');
const formatLines = (value) => (Array.isArray(value) ? value : [value]).map(formatMarked).join('<br>');
const formatAuthors = (text) => {
  const manualStrong = [];
  let source = String(text ?? '').replace(/\*\*(.+?)\*\*/g, (_, value) => {
    const token = `__MANUAL_STRONG_${manualStrong.length}__`;
    manualStrong.push(`<strong>${value}</strong>`);
    return token;
  });
  if (authorHighlightEnabled) {
    authorHighlightNames.forEach((name) => {
      if (!name) return;
      source = source.split(name).join(`<strong>${name}</strong>`);
    });
  }
  manualStrong.forEach((value, index) => {
    source = source.split(`__MANUAL_STRONG_${index}__`).join(value);
  });
  return source;
};
const formatNote = text => escapeHTML(text).split(/(\[[^\]]+\]\(https?:\/\/[^\s)]+\))/gi).map((part, i) => {
  if (i % 2 === 0) return formatMarked(part);
  const split = part.indexOf('](');
  return `<a href="${part.slice(split + 2, -1)}" target="_blank" rel="noreferrer">${formatMarked(part.slice(1, split))}</a>`;
}).join('');

const markerShapes = new Set(['◆', '◇', '•', '◦', '▪', '▫', '—']);
const renderMarker = marker => {
  if (!marker) return '';
  const symbol = escapeHTML(marker);
  return markerShapes.has(marker)
    ? `<span class="list-marker" data-marker="${symbol}" aria-hidden="true"></span>`
    : `<span class="custom-marker" aria-hidden="true">${symbol}</span>`;
};

const renderNotes = ({ notes }) => {
  if (!Array.isArray(notes)) return '';
  const items = notes.filter(note => typeof note?.text === 'string' && note.text.trim());
  if (!items.length) return '';
  return `<ul class="paper-notes">${items.map(({ text, marker = defaultNoteMarker }) => {
    return `<li>${renderMarker(marker)}<span>${formatNote(text)}</span></li>`;
  }).join('')}</ul>`;
};

const normalizePublication = (paper = {}) => {
  paper = paper && typeof paper === 'object' ? paper : {};
  return {
  year: String(paper.year ?? ''),
  type: String(paper.type ?? ''),
  title: String(paper.title ?? ''),
  authors: String(paper.authors ?? ''),
  venue: String(paper.venue ?? ''),
  notes: paper.notes,
  links: Array.isArray(paper.links) ? paper.links.filter(Boolean).map((link) => ({
    label: String(link.label ?? ''),
    url: String(link.url ?? '#')
  })) : []
};
};
const renderPapers = (publications, animate = true, revealFrom = 0) => {
  allPublications = (Array.isArray(publications) ? publications : []).map(normalizePublication);
  const visiblePapers = allPublications.slice(0, visiblePaperCount);
  if (!allPublications.length) {
    paperList.innerHTML = '<p class="paper-empty">Publications will appear here as they are added.</p>';
    papersToggle.hidden = true;
    return;
  }
  paperList.innerHTML = visiblePapers.map((paper, index) => {
    const revealClass = animate && index >= revealFrom ? ' reveal' : '';
    return `<article class="paper${revealClass}" style="--delay:${(index - revealFrom) * 80}ms"><div class="paper-year">${paper.year}</div><div class="paper-main"><p class="paper-type">${paper.type}</p><h3>${paper.title}</h3><p class="paper-meta"><span class="paper-authors">${formatAuthors(paper.authors)}</span><span class="paper-venue">${paper.venue}</span></p>${renderNotes(paper)}<div class="paper-links">${paper.links.map(link => `<a href="${link.url}" ${link.url !== '#' ? 'target="_blank" rel="noreferrer"' : ''}>${link.label} <span>↗</span></a>`).join('')}</div></div><span class="paper-index">${index + 1}</span></article>`;
  }).join('');
  if (animate && observer) paperList.querySelectorAll('.reveal').forEach(el => observer.observe(el));
  papersToggle.hidden = allPublications.length <= DEFAULT_VISIBLE_COUNT;
  papersToggle.textContent = visiblePaperCount >= allPublications.length ? 'Show less' : 'Show more';
};

const loadContent = async (profileReady) => {
  try {
    const response = await fetch('src/data/publications.json');
    if (!response.ok) throw new Error('Could not load publications');
    const data = await response.json();
    await profileReady;
    defaultNoteMarker = data._template?.marker ?? '◆';
    renderPapers(data.items || data);
  }
  catch (error) { paperList.innerHTML = '<p class="paper-error">Publications are temporarily unavailable.</p>'; }
};
papersToggle.addEventListener('click', () => {
  if (papersAnimating) return;
  papersAnimating = true;
  const buttonTop = papersToggle.getBoundingClientRect().top;
  const layoutTargets = [document.querySelector('#contact'), document.querySelector('.site-footer')].filter(Boolean);
  const targetTops = layoutTargets.map((element) => [element, element.getBoundingClientRect().top]);
  const previousCount = visiblePaperCount;
  const showingLess = visiblePaperCount >= allPublications.length;
  visiblePaperCount = showingLess
    ? DEFAULT_VISIBLE_COUNT
    : Math.min(allPublications.length, visiblePaperCount + LOAD_MORE_COUNT);
  renderPapers(allPublications, !showingLess, showingLess ? 0 : previousCount);

  const animateLayoutMove = () => {
    const deltaY = buttonTop - papersToggle.getBoundingClientRect().top;
    papersToggle.style.transition = 'none';
    papersToggle.style.transform = `translateY(${deltaY}px)`;
    requestAnimationFrame(() => {
      papersToggle.style.transition = 'transform .62s cubic-bezier(.22,.61,.36,1), background .25s, color .25s, border-color .25s';
      papersToggle.style.transform = 'translateY(0)';
    });
    targetTops.forEach(([element, top]) => {
      const delta = top - element.getBoundingClientRect().top;
      element.style.transition = 'none';
      element.style.transform = `translateY(${delta}px)`;
      requestAnimationFrame(() => {
        element.style.transition = 'transform .62s cubic-bezier(.22,.61,.36,1)';
        element.style.transform = 'translateY(0)';
      });
    });
    window.setTimeout(() => {
      papersToggle.style.transition = '';
      papersToggle.style.transform = '';
      layoutTargets.forEach((element) => {
        element.style.transition = '';
        element.style.transform = '';
      });
      papersAnimating = false;
    }, 680);
  };
  animateLayoutMove();
});


const loadResearch = async () => {
  try {
    const response = await fetch('src/data/research.json');
    if (!response.ok) throw new Error('Could not load research topics');
    const data = await response.json();
    document.querySelector('#research-intro').innerHTML = formatMarked(data.intro ?? '');
    const defaultMarker = data._template?.marker ?? '◆';
    document.querySelector('#research-topics').innerHTML = (data.items || []).map(item => {
      const marker = item.marker ?? defaultMarker;
      return `<span>${renderMarker(marker)}<span>${formatMarked(item.title)}</span></span>`;
    }).join('');
  } catch (error) { console.warn('Research topics could not be loaded.', error); }
};

const loadProfile = async () => {
  try {
    const response = await fetch('src/data/about.json');
    if (!response.ok) throw new Error('Could not load profile');
    const profile = await response.json();
    authorHighlightEnabled = profile.authorHighlight !== false && profile.authorHighlight?.enabled !== false;
    authorHighlightNames = Array.isArray(profile.authorHighlight?.names) ? profile.authorHighlight.names : [profile.name];
    document.querySelector('.wordmark span').textContent = profile.initials;
    document.querySelector('.wordmark strong').textContent = profile.name;
    document.querySelector('.hero .eyebrow').textContent = profile.role;
    document.querySelector('.hero h1').textContent = profile.headline.join(' ');
    document.querySelector('.lede').innerHTML = formatMarked(profile.bio);
    document.querySelector('.affiliation').innerHTML = `<span class="detail-label">Affiliation</span>${formatLines(profile.affiliation)}`;
    document.querySelector('.experience').innerHTML = `<span class="detail-label">Previously visited</span>${formatMarked(profile.previousVisit)}`;
    const quickFacts = profile.quickFacts || [
      { label: 'Based in', value: profile.location },
      { label: 'Research', value: profile.researchInterests },
      { label: 'Email', key: 'email', hrefPrefix: 'mailto:' }
    ];
    document.querySelector('#quick-facts').innerHTML = quickFacts.map((fact) => {
      const rawValue = fact.key ? profile[fact.key] ?? '' : fact.value ?? '';
      const value = formatMarked(rawValue);
      const href = fact.href ?? (fact.hrefPrefix ? `${fact.hrefPrefix}${rawValue}` : '');
      const content = href ? `<a class="fact-email" href="${href}">${value}</a>` : value;
      return `<span><b>${formatMarked(fact.label ?? '')}</b>${content}</span>`;
    }).join('');
    const portrait = document.querySelector('.portrait-frame img');
    if (profile.portrait && portrait.getAttribute('src') !== profile.portrait) {
      portrait.closest('picture')?.querySelector('source')?.remove();
      portrait.src = profile.portrait;
    }
    portrait.alt = `${profile.name} portrait`;
    document.querySelector('.email-link').href = `mailto:${profile.email}`;
    document.querySelector('.email-link').firstChild.textContent = `${profile.email} `;
    const profileIcons = profile.profileIcons || [];
    document.querySelector('#social-links').innerHTML = profileIcons.map((item) => {
      const href = item.url || (item.key ? profile.links?.[item.key] : '') || '#';
      return `<a href="${href}" ${href !== '#' ? 'target="_blank" rel="noreferrer"' : ''} aria-label="${item.label}"><img class="social-icon" src="${item.icon}" alt="">${item.label}</a>`;
    }).join('');
  } catch (error) { console.warn('Profile data could not be loaded.', error); }
};
const root = document.documentElement;
const themeButton = document.querySelector('.theme-toggle');
const menuButton = document.querySelector('.menu-toggle');
const siteHeader = document.querySelector('.site-header');
const mobileMenu = document.querySelector('.mobile-nav');
const desktopMenu = document.querySelector('#primary-navigation');
let storedTheme;
try { storedTheme = localStorage.getItem('theme'); }
catch { /* Storage is optional. Use the system theme. */ }
mobileMenu.innerHTML = desktopMenu.innerHTML;
if (storedTheme === 'dark' || (!storedTheme && matchMedia('(prefers-color-scheme: dark)').matches)) root.dataset.theme = 'dark';
const updateThemeLabel = () => themeButton.setAttribute('aria-label', root.dataset.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'); updateThemeLabel();
themeButton.addEventListener('click', () => {
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  updateThemeLabel();
  try { localStorage.setItem('theme', root.dataset.theme); }
  catch { /* Keep the selection for this page only. */ }
});
const closeMobileMenu = () => {
  if (!siteHeader.classList.contains('menu-open')) return;
  siteHeader.classList.remove('menu-open'); document.body.classList.remove('mobile-menu-open'); menuButton.setAttribute('aria-expanded', 'false'); menuButton.setAttribute('aria-label', 'Open navigation'); };
menuButton.addEventListener('click', () => { const isOpen = siteHeader.classList.toggle('menu-open'); document.body.classList.toggle('mobile-menu-open', isOpen); menuButton.setAttribute('aria-expanded', String(isOpen)); menuButton.setAttribute('aria-label', isOpen ? 'Close navigation' : 'Open navigation'); });
mobileMenu.querySelectorAll('a').forEach(link => link.addEventListener('click', closeMobileMenu));
document.addEventListener('click', event => { if (siteHeader.classList.contains('menu-open') && !siteHeader.contains(event.target) && !mobileMenu.contains(event.target)) closeMobileMenu(); });
document.addEventListener('keydown', event => { if (event.key === 'Escape') closeMobileMenu(); });
window.addEventListener('scroll', closeMobileMenu, { passive: true });
document.querySelector('#year').textContent = new Date().getFullYear();
const observer = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    entry.target.classList.add('is-visible');
    observer.unobserve(entry.target);
  }
}, { threshold: 0.12 }) : null;
if (observer) {
  root.classList.add('reveal-enabled');
  document.querySelectorAll('.reveal').forEach(el => observer.observe(el));
}
loadResearch();
const profileReady = loadProfile();
loadContent(profileReady);
