document.addEventListener('DOMContentLoaded', () => {

    // 1. Scroll Progress Bar Indicator
    const scrollProgress = document.getElementById('scrollProgress');
    
    // 2. Back-to-Top Button Toggle
    const backToTopBtn = document.getElementById('backToTopBtn');

    window.addEventListener('scroll', () => {
        const scrollTop = window.scrollY;
        const docHeight = document.documentElement.scrollHeight - window.innerHeight;
        const scrollPercent = (scrollTop / docHeight) * 100;
        
        if (scrollProgress) {
            scrollProgress.style.width = `${scrollPercent}%`;
        }

        if (backToTopBtn) {
            if (window.scrollY > 400) {
                backToTopBtn.classList.add('visible');
            } else {
                backToTopBtn.classList.remove('visible');
            }
        }
    });

    if (backToTopBtn) {
        backToTopBtn.addEventListener('click', () => {
            window.scrollTo({
                top: 0,
                behavior: 'smooth'
            });
        });
    }

    // 3. Animated Metric Counter Engine
    const counters = document.querySelectorAll('.counter');
    let hasAnimatedCounters = false;

    const startCounters = () => {
        counters.forEach(counter => {
            const target = +counter.getAttribute('data-target');
            const duration = 1800;
            const stepTime = 20;
            const steps = duration / stepTime;
            const increment = target / steps;
            let current = 0;

            const timer = setInterval(() => {
                current += increment;
                if (current >= target) {
                    counter.textContent = target;
                    clearInterval(timer);
                } else {
                    counter.textContent = Math.ceil(current);
                }
            }, stepTime);
        });
    };

    const metricsSection = document.getElementById('metrics');
    if (metricsSection) {
        const metricsObserver = new IntersectionObserver((entries) => {
            if (entries[0].isIntersecting && !hasAnimatedCounters) {
                hasAnimatedCounters = true;
                startCounters();
            }
        }, { threshold: 0.3 });

        metricsObserver.observe(metricsSection);
    }

    // 4. Theme Toggle (Light / Dark Mode)
    const themeToggleBtn = document.getElementById('themeToggleBtn');

    // Shared with the dashboard pages, so both use the same theme
    function setTheme(theme) {
        document.documentElement.setAttribute('data-theme', theme);
        themeToggleBtn.textContent = theme === 'dark' ? '🌙 Theme' : '☀️ Theme';
        try { localStorage.setItem('neutrixTheme', theme); } catch (e) {}
    }
    let savedTheme = 'light';
    try { savedTheme = localStorage.getItem('neutrixTheme') || 'light'; } catch (e) {}
    setTheme(savedTheme === 'dark' ? 'dark' : 'light');

    themeToggleBtn.addEventListener('click', () => {
        const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        setTheme(isDark ? 'light' : 'dark');
    });

    // 5. 3D Interactive Card Tilt
    const tiltCards = document.querySelectorAll('.tilt-card');
    tiltCards.forEach(card => {
        card.addEventListener('mousemove', (e) => {
            const rect = card.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            
            const centerX = rect.width / 2;
            const centerY = rect.height / 2;
            
            const rotateX = ((y - centerY) / centerY) * -8;
            const rotateY = ((x - centerX) / centerX) * 8;
            
            card.style.transform = `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-4px)`;
        });

        card.addEventListener('mouseleave', () => {
            card.style.transform = 'perspective(1000px) rotateX(0deg) rotateY(0deg) translateY(0px)';
        });
    });

    // 6. Rotating Eyebrow Tagline
    const rotatingTagline = document.getElementById('rotatingTagline');
    const taglines = [
        "AI RECOVERY COMPANION",
        "DISCHARGE SUMMARY EXPLAINER",
        "DOSEGUARD PRESCRIPTION MANAGER",
        "RED-FLAG SAFETY ENGINE"
    ];
    let tagIndex = 0;

    setInterval(() => {
        if (rotatingTagline) {
            rotatingTagline.classList.add('fade-out');
            setTimeout(() => {
                tagIndex = (tagIndex + 1) % taglines.length;
                rotatingTagline.textContent = taglines[tagIndex];
                rotatingTagline.classList.remove('fade-out');
            }, 400);
        }
    }, 3500);

    // 7. Active Navigation Auto Highlight Pill on Scroll
    const sections = document.querySelectorAll('section[id]');
    const navItems = document.querySelectorAll('.nav-links a.nav-item');

    window.addEventListener('scroll', () => {
        let currentSec = '';
        sections.forEach(sec => {
            const secTop = sec.offsetTop - 120;
            const secHeight = sec.offsetHeight;
            if (window.scrollY >= secTop && window.scrollY < secTop + secHeight) {
                currentSec = sec.getAttribute('id');
            }
        });

        navItems.forEach(item => {
            item.classList.remove('active');
            if (item.getAttribute('href') === `#${currentSec}`) {
                item.classList.add('active');
            }
        });
    });

    // 8. Sample Output Drawer Toggle with Skeleton Loading State
    const drawerToggleBtn = document.getElementById('drawerToggleBtn');
    const sampleDrawer = document.getElementById('sampleDrawer');
    const skeletonLoader = document.getElementById('skeletonLoader');
    const drawerRealContent = document.getElementById('drawerRealContent');

    if (drawerToggleBtn && sampleDrawer && skeletonLoader && drawerRealContent) {
        drawerToggleBtn.addEventListener('click', () => {
            const isOpen = sampleDrawer.classList.contains('open');

            if (!isOpen) {
                sampleDrawer.classList.add('open');
                drawerToggleBtn.textContent = '✕ Close Sample Output';
                
                skeletonLoader.classList.remove('hidden-loader');
                drawerRealContent.classList.add('hidden-content');

                setTimeout(() => {
                    skeletonLoader.classList.add('hidden-loader');
                    drawerRealContent.classList.remove('hidden-content');
                }, 500);
            } else {
                sampleDrawer.classList.remove('open');
                drawerToggleBtn.textContent = '⚡ View Sample Output';
            }
        });
    }

    // 9. Mouse Spotlight Radial Glow on Team Cards
    const spotlightCards = document.querySelectorAll('.spotlight-card');
    spotlightCards.forEach(card => {
        card.addEventListener('mousemove', (e) => {
            const rect = card.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            
            card.style.setProperty('--mouse-x', `${x}px`);
            card.style.setProperty('--mouse-y', `${y}px`);
        });
    });

    // 10. Animated Accordion Controls
    const accordionItems = document.querySelectorAll('.accordion-item');

    accordionItems.forEach(item => {
        const header = item.querySelector('.accordion-header');
        header.addEventListener('click', () => {
            const isActive = item.classList.contains('active');
            
            accordionItems.forEach(otherItem => {
                otherItem.classList.remove('active');
                const icon = otherItem.querySelector('.acc-icon');
                if (icon) icon.textContent = '+';
            });

            if (!isActive) {
                item.classList.add('active');
                const icon = item.querySelector('.acc-icon');
                if (icon) icon.textContent = '−';
            }
        });
    });

    // 11. Scroll-Reveal Animation Observer
    const revealElements = document.querySelectorAll('.scroll-reveal');

    const revealObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('revealed');
            }
        });
    }, {
        threshold: 0.1,
        rootMargin: '0px 0px -40px 0px'
    });

    revealElements.forEach(el => revealObserver.observe(el));

    // 12. Smooth Navigation Scrolling
    const navLinks = document.querySelectorAll('.nav-links a, .hero-cta-group a, .card-link');

    navLinks.forEach(link => {
        if (link.getAttribute('href')) {
            link.addEventListener('click', (e) => {
                const targetHref = link.getAttribute('href');
                if (targetHref && targetHref.startsWith('#')) {
                    e.preventDefault();
                    const targetSec = document.querySelector(targetHref);
                    if (targetSec) {
                        targetSec.scrollIntoView({ behavior: 'smooth' });
                    }
                }
            });
        }
    });
});

// ---------- Section 03: feature tabs + "Open all" ----------
(function () {
    const hub = document.getElementById('fxHub');
    if (!hub) return;
    const tabs = [...hub.querySelectorAll('.fx-tab')];
    const cards = [...hub.querySelectorAll('.fx-card')];
    const allBtn = document.getElementById('fxExpand');
    const show = cat => {
        tabs.forEach(t => { const on = t.dataset.cat === cat; t.classList.toggle('active', on); t.setAttribute('aria-selected', on); });
        cards.forEach(c => {
            const vis = cat === 'all' || c.dataset.cat === cat;
            c.hidden = !vis;
            if (vis) { c.style.animation = 'none'; void c.offsetWidth; c.style.animation = ''; }
        });
    };
    const swap = cat => document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches
        ? document.startViewTransition(() => show(cat)) : show(cat);
    tabs.forEach(t => t.addEventListener('click', () => { swap(t.dataset.cat); t.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); }));
    hub.querySelector('.fx-tabs').addEventListener('keydown', e => {
        const i = tabs.indexOf(document.activeElement);
        if (i < 0 || !['ArrowRight', 'ArrowLeft'].includes(e.key)) return;
        const n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
        n.focus(); n.click(); e.preventDefault();
    });
    const sync = () => {
        const vis = cards.filter(c => !c.hidden);
        const allOpen = vis.length && vis.every(c => c.open);
        allBtn.textContent = allOpen ? 'Close all' : 'Open all';
        allBtn.setAttribute('aria-pressed', allOpen);
    };
    allBtn.addEventListener('click', () => {
        const vis = cards.filter(c => !c.hidden);
        const open = !vis.every(c => c.open);
        vis.forEach(c => { c.open = open; });
        sync();
    });
    cards.forEach(c => c.addEventListener('toggle', sync));
    tabs.forEach(t => t.addEventListener('click', sync));
})();

// ---------- See it in action: real screens that play on their own ----------
(function () {
    const tour = document.getElementById('tour');
    if (!tour) return;
    const steps = [...tour.querySelectorAll('.hx-step')];
    const imgs = [...tour.querySelectorAll('.hx-screens img')];
    const playBtn = tour.querySelector('.hx-play');
    const MS = 4500;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let i = 0, timer = 0, paused = calm, visible = false, hover = false;
    tour.style.setProperty('--hx-t', MS + 'ms');
    // Screens match the site: light shots in light mode, dark shots in dark mode
    function themeShots() {
        const dark = document.documentElement.getAttribute('data-theme') === 'dark';
        imgs.forEach(im => {
            const want = im.getAttribute('src').replace(/(-dark)?\.jpg/, dark ? '-dark.jpg' : '.jpg');
            if (want !== im.getAttribute('src')) im.setAttribute('src', want);
        });
    }
    themeShots();
    new MutationObserver(themeShots).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    function show(n) {
        i = (n + steps.length) % steps.length;
        steps.forEach((s, k) => {
            const on = k === i;
            s.classList.toggle('on', on);
            s.setAttribute('aria-pressed', on);
            if (on) { const bar = s.querySelector('.hx-bar i'); bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = ''; }
        });
        imgs.forEach((im, k) => { im.classList.toggle('on', k === i); if (Math.abs(k - i) <= 1) im.loading = 'eager'; });
        const s = steps[i];
        if (s.parentElement.scrollWidth > s.parentElement.clientWidth) s.parentElement.scrollTo({ left: s.offsetLeft - 16, behavior: 'smooth' });
        arm();
    }
    function running() { return !paused && !hover && visible && !document.hidden; }
    function arm() {
        clearTimeout(timer);
        tour.classList.toggle('paused', !running());
        if (running()) timer = setTimeout(() => show(i + 1), MS);
    }
    steps.forEach((s, k) => s.addEventListener('click', () => show(k)));
    playBtn.addEventListener('click', () => {
        paused = !paused;
        playBtn.textContent = paused ? '▶' : '❚❚';
        playBtn.setAttribute('aria-label', paused ? 'Play the tour' : 'Pause the tour');
        if (!paused) show(i + 1); else arm();
    });
    if (calm) { playBtn.textContent = '▶'; playBtn.setAttribute('aria-label', 'Play the tour'); }
    const frame = tour.querySelector('.hx-wrap');
    frame.addEventListener('mouseenter', () => { hover = true; arm(); });
    frame.addEventListener('mouseleave', () => { hover = false; show(i); });
    frame.addEventListener('focusin', () => { hover = true; arm(); });
    frame.addEventListener('focusout', () => { hover = false; arm(); });
    document.addEventListener('visibilitychange', arm);
    new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) show(i); else arm(); }, { threshold: 0.35 }).observe(tour);
})();
