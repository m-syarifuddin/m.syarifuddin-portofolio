$(document).ready(function () {

    $('#menu').click(function () {
        $(this).toggleClass('fa-times');
        $('.navbar').toggleClass('nav-toggle');
    });

    $(window).on('scroll load', function () {
        $('#menu').removeClass('fa-times');
        $('.navbar').removeClass('nav-toggle');

        if (window.scrollY > 60) {
            document.querySelector('#scroll-top').classList.add('active');
        } else {
            document.querySelector('#scroll-top').classList.remove('active');
        }

        // scroll spy
        $('section').each(function () {
            let height = $(this).height();
            let offset = $(this).offset().top - 200;
            let top = $(window).scrollTop();
            let id = $(this).attr('id');

            if (top > offset && top < offset + height) {
                $('.navbar ul li a').removeClass('active');
                $('.navbar').find(`[href="#${id}"]`).addClass('active');
            }
        });
    });

    // smooth scrolling
    $('a[href*="#"]').on('click', function (e) {
        e.preventDefault();
        $('html, body').animate({
            scrollTop: $($(this).attr('href')).offset().top,
        }, 500, 'linear')
    });

    // <!-- emailjs to mail contact form data -->
    $("#contact-form").submit(function (event) {
        emailjs.init("user_TTDmetQLYgWCLzHTDgqxm");
        const form = event.currentTarget;
        const contactPayload = {
            name: form.elements.name.value,
            email: form.elements.email.value,
            phone: form.elements.phone.value,
            message: form.elements.message.value
        };
        fetch("/api/contact/messages", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(contactPayload)
        }).catch(() => {});

        emailjs.sendForm('contact_service', 'template_contact', '#contact-form')
            .then(function (response) {
                console.log('SUCCESS!', response.status, response.text);
                document.getElementById("contact-form").reset();
                alert("Form Submitted Successfully");
            }, function (error) {
                console.log('FAILED...', error);
                alert("Form Submission Failed! Try Again");
            });
        event.preventDefault();
    });
    // <!-- emailjs to mail contact form data -->

});

document.addEventListener('visibilitychange',
    function () {
        if (document.visibilityState === "visible") {
            document.title = "Portfolio | M. Syarifuddin";
            $("#favicon").attr("href", "assets/images/favicon.png");
        }
        else {
            document.title = "Come Back To Portfolio";
            $("#favicon").attr("href", "assets/images/favhand.png");
        }
    });


// <!-- typed js effect starts -->
var typed = new Typed(".typing-text", {
    strings: ["frontend development", "backend development", "web designing", "android development", "web development"],
    loop: true,
    typeSpeed: 50,
    backSpeed: 25,
    backDelay: 500,
});
// <!-- typed js effect ends -->

async function fetchData(type = "skills") {
    let response
    try {
        type === "skills"
            ? response = await fetch("/api/skills")
            : response = await fetch("/api/projects");
        if (!response.ok) throw new Error("API unavailable");
        return await response.json();
    } catch (error) {
        response = await fetch(type === "skills" ? "skills.json" : "./projects/projects.json");
        return await response.json();
    }
}

function showSkills(skills) {
    let skillsContainer = document.getElementById("skillsContainer");
    let skillHTML = "";
    skills.filter(skill => skill.enabled !== false).sort((a, b) => (a.order || 0) - (b.order || 0)).forEach(skill => {
        skillHTML += `
        <div class="bar">
              <div class="info">
                <img src=${skill.icon} alt="skill" />
                <span>${skill.name}</span>
              </div>
            </div>`
    });
    skillsContainer.innerHTML = skillHTML;
}

function showProjects(projects) {
    let projectsContainer = document.querySelector("#work .box-container");
    let projectHTML = "";
    projects.filter(project => project.enabled !== false).sort((a, b) => (a.order || 0) - (b.order || 0)).slice(0, 10).filter(project => project.category != "android").forEach(project => {
        const image = project.image && (/^https?:\/\//i.test(project.image) || project.image.startsWith("/uploads/"))
            ? project.image
            : (project.image && project.image.startsWith("/assets/")
                ? project.image
                : `/assets/images/projects/${project.image}.png`);
        projectHTML += `
        <article class="box">
          <img draggable="false" src="${image}" alt="${project.name}" />
          <div class="content">
            <div class="tag">
              <h3>${project.name}</h3>
            </div>
            <div class="desc">
              <p>${project.desc}</p>
              <div class="btns">
                <a href="${project.links.view}" class="btn" target="_blank" rel="noopener noreferrer"><i class="fas fa-eye"></i> View</a>
                <a href="${project.links.code}" class="btn" target="_blank" rel="noopener noreferrer">Code <i class="fas fa-code"></i></a>
              </div>
            </div>
          </div>
        </article>`
    });
    projectsContainer.innerHTML = projectHTML;

    /* ===== SCROLL REVEAL ANIMATION ===== */
    const srtop = ScrollReveal({
        origin: 'top',
        distance: '80px',
        duration: 1000,
        reset: true
    });

    /* SCROLL PROJECTS */
    srtop.reveal('.work .box', { interval: 200 });

}

fetchData().then(data => {
    showSkills(data);
});

fetchData("projects").then(data => {
    showProjects(data);
});

async function loadPortfolioContent() {
    try {
        const [profile, education, experience, contact, settings] = await Promise.all([
            fetch("/api/profile").then(r => r.json()),
            fetch("/api/education").then(r => r.json()),
            fetch("/api/experience").then(r => r.json()),
            fetch("/api/contact").then(r => r.json()),
            fetch("/api/settings").then(r => r.json())
        ]);

        document.title = settings.title || document.title;
        if (settings.description) document.querySelector('meta[name="description"]')?.setAttribute("content", settings.description);
        if (settings.keywords) document.querySelector('meta[name="keywords"]')?.setAttribute("content", settings.keywords);
        if (settings.favicon) document.getElementById("favicon")?.setAttribute("href", settings.favicon);

        const heroName = document.querySelector(".home .content h2");
        if (heroName) heroName.innerHTML = `Hi There,<br/> I'm <span>${escapeHtml(profile.shortName || profile.name)}</span>`;
        const aboutName = document.querySelector(".about .content h3");
        if (aboutName) aboutName.textContent = `I'm ${profile.shortName || profile.name}`;
        const profession = document.querySelector(".about .content .tag");
        if (profession) profession.textContent = profile.profession || "";
        const aboutText = document.querySelector(".about .content > p");
        if (aboutText) aboutText.textContent = profile.description || "";
        if (profile.photo) document.querySelector(".about .image img")?.setAttribute("src", profile.photo);
        if (profile.heroImage) document.querySelector(".home .image img")?.setAttribute("src", profile.heroImage);

        const aboutBox = document.querySelector(".about .box-container .box");
        if (aboutBox) aboutBox.innerHTML = `<p><span> email : </span>${escapeHtml(profile.email || "")}</p><p><span> place : </span>${escapeHtml(profile.location || "")}</p>`;
        if (profile.resume) document.querySelector(".resumebtn a")?.setAttribute("href", profile.resume);

        const socialLinks = profile.social || {};
        const homeSocials = {
            linkedin: socialLinks.linkedin,
            github: socialLinks.github,
            twitter: socialLinks.twitter,
            telegram: socialLinks.telegram,
            instagram: socialLinks.instagram,
            dev: socialLinks.dev
        };
        Object.entries(homeSocials).forEach(([name, url]) => {
            const link = document.querySelector(`.social-icons .${name}`);
            if (link) {
                link.closest("li").style.display = url ? "" : "none";
                if (url) {
                    link.setAttribute("href", url);
                    link.setAttribute("target", "_blank");
                    link.setAttribute("rel", "noopener noreferrer");
                }
            }
        });

        const footerLinks = document.querySelectorAll(".footer .share a");
        const footerSocialUrls = [socialLinks.linkedin, socialLinks.github, socialLinks.email || `mailto:${profile.email || ""}`, socialLinks.twitter, socialLinks.telegram];
        footerLinks.forEach((link, index) => {
            if (footerSocialUrls[index]) link.setAttribute("href", footerSocialUrls[index]);
        });

        const educationContainer = document.querySelector("#education .box-container");
        if (educationContainer) educationContainer.innerHTML = education.filter(x => x.enabled !== false).sort((a,b)=>(a.order||0)-(b.order||0)).map(x => `
          <div class="box"><div class="image"><img draggable="false" src="${x.image}" alt=""></div><div class="content">
          <h3>${escapeHtml(x.degree)}</h3><p>${escapeHtml(x.institution)}</p><h4>${escapeHtml(x.startYear)}-${escapeHtml(x.endYear)} | ${escapeHtml(x.description)}</h4></div></div>`).join("");

        const experienceContainer = document.querySelector("#experience .timeline");
        if (experienceContainer) {
            experienceContainer.innerHTML = renderExperiencePreview(experience);
            experienceContainer.classList.add("has-experience-gallery");
        }

        const footerContact = document.querySelector(".footer .box-container .box:last-child");
        if (footerContact) {
            const paragraphs = footerContact.querySelectorAll("p");
            if (paragraphs[0]) paragraphs[0].innerHTML = `<i class="fas fa-phone"></i>${escapeHtml(contact.phone || "")}`;
            if (paragraphs[1]) paragraphs[1].innerHTML = `<i class="fas fa-envelope"></i>${escapeHtml(contact.email || "")}`;
            if (paragraphs[2]) paragraphs[2].innerHTML = `<i class="fas fa-map-marked-alt"></i>${escapeHtml(contact.address || "")}`;
        }
        const footerTitle = document.querySelector(".footer .box:first-child h3");
        if (footerTitle) footerTitle.textContent = settings.logo || `${profile.shortName || profile.name} Portfolio`;
        const credit = document.querySelector(".footer .credit");
        if (credit) credit.innerHTML = `Designed with <i class="fa fa-heart pulse"></i> by <a href="${profile.social?.linkedin || "#"}">${escapeHtml(settings.copyright || profile.name)}</a>`;

        if (profile.roles?.length && window.Typed) {
            if (window.portfolioTyped) window.portfolioTyped.destroy();
            window.portfolioTyped = new Typed(".typing-text", { strings: profile.roles, loop: true, typeSpeed: 50, backSpeed: 25, backDelay: 500 });
        }
    } catch (error) {
        console.warn("Portfolio API unavailable; using existing static content.", error);
    }
}

function escapeHtml(value) {
    return String(value || "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
}
function formatDate(value) {
    if (!value) return "";
    const [year, month] = value.split("-");
    if (!month) return year;
    return new Date(`${value}-01T00:00:00`).toLocaleDateString("en-US", { month: "short", year: "numeric" });
}
function renderExperiencePreview(items) {
    const categories = [
        ["work", "Work Experience", "fas fa-briefcase"],
        ["organization", "Organizational Experience", "fas fa-users"],
        ["internship", "Internship Experience", "fas fa-user-graduate"],
        ["project", "Project Experience", "fas fa-code"]
    ];
    return `<div class="experience-gallery">${categories.map(([category, title, icon]) => {
        const entries = items.filter(x => x.enabled !== false && (x.category || "work") === category).sort((a,b)=>(a.order||0)-(b.order||0));
        if (!entries.length) return "";
        return `<section class="experience-group"><h3><i class="${icon}"></i> ${title}</h3><div class="experience-grid">${entries.map(x => `
          <article class="experience-card"><div class="experience-image">${x.image ? `<button type="button" class="experience-image-button" data-experience-lightbox data-image="${escapeHtml(x.image)}" data-title="${escapeHtml(x.company)}" data-description="${escapeHtml(x.description)}" aria-label="Perbesar foto ${escapeHtml(x.company)}"><img src="${escapeHtml(x.image)}" alt="${escapeHtml(x.company)}"></button>` : `<span><i class="${icon}"></i></span>`}</div>
          <div class="experience-card-body"><h4>${escapeHtml(x.company)}</h4><h5>${escapeHtml(x.position)}</h5><p>${escapeHtml(formatDate(x.startDate))}${x.startDate ? " - " : ""}${x.current ? "Present" : escapeHtml(formatDate(x.endDate))}</p>${x.location ? `<p class="experience-location">${escapeHtml(x.location)}</p>` : ""}</div></article>`).join("")}</div></section>`;
    }).join("")}</div>`;
}

loadPortfolioContent();

// <!-- tilt js effect starts -->
VanillaTilt.init(document.querySelectorAll(".tilt"), {
    max: 15,
});
// <!-- tilt js effect ends -->


// pre loader start
// function loader() {
//     document.querySelector('.loader-container').classList.add('fade-out');
// }
// function fadeOut() {
//     setInterval(loader, 500);
// }
// window.onload = fadeOut;
// pre loader end

// disable developer mode
document.onkeydown = function (e) {
    if (e.keyCode == 123) {
        return false;
    }
    if (e.ctrlKey && e.shiftKey && e.keyCode == 'I'.charCodeAt(0)) {
        return false;
    }
    if (e.ctrlKey && e.shiftKey && e.keyCode == 'C'.charCodeAt(0)) {
        return false;
    }
    if (e.ctrlKey && e.shiftKey && e.keyCode == 'J'.charCodeAt(0)) {
        return false;
    }
    if (e.ctrlKey && e.keyCode == 'U'.charCodeAt(0)) {
        return false;
    }
}

// Start of Tawk.to Live Chat
var Tawk_API = Tawk_API || {}, Tawk_LoadStart = new Date();
(function () {
    var s1 = document.createElement("script"), s0 = document.getElementsByTagName("script")[0];
    s1.async = true;
    s1.src = 'https://embed.tawk.to/60df10bf7f4b000ac03ab6a8/1f9jlirg6';
    s1.charset = 'UTF-8';
    s1.setAttribute('crossorigin', '*');
    s0.parentNode.insertBefore(s1, s0);
})();
// End of Tawk.to Live Chat


/* ===== SCROLL REVEAL ANIMATION ===== */
const srtop = ScrollReveal({
    origin: 'top',
    distance: '80px',
    duration: 1000,
    reset: true
});

/* SCROLL HOME */
srtop.reveal('.home .content h3', { delay: 200 });
srtop.reveal('.home .content p', { delay: 200 });
srtop.reveal('.home .content .btn', { delay: 200 });

srtop.reveal('.home .image', { delay: 400 });
srtop.reveal('.home .linkedin', { interval: 600 });
srtop.reveal('.home .github', { interval: 800 });
srtop.reveal('.home .twitter', { interval: 1000 });
srtop.reveal('.home .telegram', { interval: 600 });
srtop.reveal('.home .instagram', { interval: 600 });
srtop.reveal('.home .dev', { interval: 600 });

/* SCROLL ABOUT */
srtop.reveal('.about .content h3', { delay: 200 });
srtop.reveal('.about .content .tag', { delay: 200 });
srtop.reveal('.about .content p', { delay: 200 });
srtop.reveal('.about .content .box-container', { delay: 200 });
srtop.reveal('.about .content .resumebtn', { delay: 200 });


/* SCROLL SKILLS */
srtop.reveal('.skills .container', { interval: 200 });
srtop.reveal('.skills .container .bar', { delay: 400 });

/* SCROLL EDUCATION */
srtop.reveal('.education .box', { interval: 200 });

/* SCROLL PROJECTS */
srtop.reveal('.work .box', { interval: 200 });

/* SCROLL EXPERIENCE */
srtop.reveal('.experience .timeline', { delay: 400 });
srtop.reveal('.experience .timeline .container', { interval: 400 });

/* SCROLL CONTACT */
srtop.reveal('.contact .container', { delay: 400 });
srtop.reveal('.contact .container .form-group', { delay: 400 });