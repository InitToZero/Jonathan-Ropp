const navigationItems = [
    { label: "About", href: "about.html" },
    { label: "Personal Projects", href: "personal-projects.html" },
    { label: "Professional", href: "professional.html" }
];

document.querySelectorAll("[data-site-header]").forEach((header) => {
    const heading = document.createElement("h1");
    const link = document.createElement("a");
    link.href = "about.html";
    link.textContent = "Jonathan Ropp";
    heading.append(link);
    header.replaceChildren(heading);
});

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
            { label: "About", href: "about.html" },
            { label: "Personal Projects", href: "personal-projects.html" },
            { label: "Professional", href: "professional.html" }
        ]
    },
    {
        heading: "Projects",
        links: [
            { label: "Favorite Recipes", href: "recipes.html" },
            { label: "Adventure Log", href: "adventure-log.html" }
        ]
    },
    {
        heading: "Connect",
        links: [
            { label: "LinkedIn", href: "https://www.linkedin.com/in/jonathan-ropp-93332316a" },
            { label: "GitHub", href: "https://github.com/InitToZero" }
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
