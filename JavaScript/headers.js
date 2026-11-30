const navigationItems = [
    { label: "Professional", href: "professional.html" },
    { label: "Personal Projects", href: "personal-projects.html" },
    { label: "About", href: "about.html" }
];

const mainNavigation = document.querySelector(".main-navigation");
if (mainNavigation) {
    const githubLink = document.createElement("a");
    githubLink.href = "https://github.com/InitToZero/Jonathan-Ropp";
    githubLink.textContent = "GitHub for this site";
    githubLink.className = "github-link";
    mainNavigation.append(githubLink);
}

document.querySelectorAll("[data-site-navigation]").forEach((navigation) => {
    navigationItems.forEach(({ label, href }) => {
        const link = document.createElement("a");
        link.href = href;
        link.textContent = label;
        navigation.appendChild(link);
    });
});

const footerSections = [
    {
        heading: "Explore",
        links: [
            { label: "Professional", href: "professional.html" },
            { label: "Personal Projects", href: "personal-projects.html" },
            { label: "About", href: "about.html" }
        ]
    },
    {
        heading: "Projects",
        links: [
            { label: "Favorite Recipes", href: "recipes.html" }
        ]
    },
    {
        heading: "Connect",
        links: [
            { label: "LinkedIn", href: "https://www.linkedin.com/in/jonathan-ropp-93332316a" },
            { label: "GitHub", href: "https://github.com/InitToZero" },
            { label: "Dev tools", href: "#dev-tools-dialog", className: "site-footer-dev-tools-link" }
        ]
    }
];

const siteFooter = document.createElement("footer");
siteFooter.className = "site-footer";
const footerContent = document.createElement("div");
footerContent.className = "site-footer-content";

footerSections.forEach(({ heading, links }, index) => {
    const section = document.createElement("section");
    const sectionHeading = document.createElement("h2");
    const list = document.createElement("ul");

    sectionHeading.id = `site-footer-heading-${index + 1}`;
    sectionHeading.textContent = heading;
    section.setAttribute("aria-labelledby", sectionHeading.id);

    links.forEach(({ label, href, className }) => {
        const item = document.createElement("li");
        const link = document.createElement("a");
        link.href = href;
        link.textContent = label;
        if (className) {
            link.className = className;
        }
        item.appendChild(link);
        list.appendChild(item);
    });

    section.append(sectionHeading, list);
    footerContent.appendChild(section);
});

siteFooter.appendChild(footerContent);
document.body.appendChild(siteFooter);
