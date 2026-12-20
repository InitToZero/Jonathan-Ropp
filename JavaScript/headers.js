const navigationItems = [
    { label: "About", href: "about.html" },
    { label: "Personal Projects", href: "personal-projects.html" },
    { label: "Professional", href: "professional.html" }
];

const siteThemes = [
    { id: "default", label: "Default" },
    { id: "forest", label: "Forest" },
    { id: "ocean", label: "Ocean" },
    { id: "christmas", label: "Christmas" }
];
const headerAccountActions = [];
let currentUser = null;
let isSigningOut = false;
const themeStorageKey = "site-theme";
const storedTheme = localStorage.getItem(themeStorageKey);
const migratedTheme = storedTheme === "test" ? "forest" : storedTheme;
const activeTheme = siteThemes.some(({ id }) => id === migratedTheme) ? migratedTheme : "default";
if (storedTheme === "test") {
    localStorage.setItem(themeStorageKey, activeTheme);
}
document.body.dataset.theme = activeTheme;

function makeSignInLink(className = "") {
    const link = document.createElement("a");
    link.href = "#sign-in";
    link.textContent = "Sign in";
    link.className = className;
    link.dataset.siteSignInOpen = "";
    return link;
}

function updateAccountLinks(user) {
    currentUser = user;
    headerAccountActions.forEach(({ link, userMessage }) => {
        link.href = user ? "#sign-out" : "#sign-in";
        link.textContent = user ? "Sign out" : "Sign in";
        userMessage.hidden = !user;
        userMessage.textContent = user ? `Signed in as: ${user.email}` : "";
    });
}

document.querySelectorAll("[data-site-header]").forEach((header) => {
    const heading = document.createElement("h1");
    const link = document.createElement("a");
    link.href = "about.html";
    link.textContent = "Jonathan Ropp";
    heading.append(link);

    const themePicker = document.createElement("div");
    themePicker.className = "site-theme-picker";
    const themeLabel = document.createElement("label");
    themeLabel.htmlFor = "site-theme-select";
    themeLabel.textContent = "Theme";
    const themeSelect = document.createElement("select");
    themeSelect.id = "site-theme-select";

    siteThemes.forEach(({ id, label }) => {
        const option = document.createElement("option");
        option.value = id;
        option.textContent = label;
        themeSelect.appendChild(option);
    });

    themeSelect.value = activeTheme;
    themeSelect.addEventListener("change", () => {
        document.body.dataset.theme = themeSelect.value;
        localStorage.setItem(themeStorageKey, themeSelect.value);
    });
    themePicker.append(themeLabel, themeSelect);
    header.replaceChildren(heading, themePicker);
});

document.querySelectorAll("[data-site-navigation]").forEach((navigation) => {
    navigationItems.forEach(({ label, href }) => {
        const link = document.createElement("a");
        link.href = href;
        link.textContent = label;
        navigation.appendChild(link);
    });
});

document.querySelectorAll(".main-navigation").forEach((navigationHeader) => {
    const accountActions = document.createElement("div");
    accountActions.className = "site-account-actions";
    const userMessage = document.createElement("span");
    userMessage.className = "site-account-user";
    userMessage.hidden = true;
    const accountLink = makeSignInLink("site-sign-in-link");
    headerAccountActions.push({ link: accountLink, userMessage });
    accountActions.append(userMessage, accountLink);
    navigationHeader.append(accountActions);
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
            { label: "Game Rules", href: "game-rules.html" },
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
        const link = href === "#sign-in"
            ? makeSignInLink(className)
            : document.createElement("a");
        link.href = href;
        link.textContent = label;
        if (className && href !== "#sign-in") {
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

const signInDialog = document.createElement("dialog");
signInDialog.className = "site-sign-in-dialog";
signInDialog.setAttribute("aria-labelledby", "site-sign-in-title");
signInDialog.setAttribute("aria-describedby", "site-sign-in-description");

const dialogHeader = document.createElement("div");
dialogHeader.className = "site-sign-in-dialog-header";
const dialogTitle = document.createElement("h2");
dialogTitle.id = "site-sign-in-title";
dialogTitle.textContent = "Sign in";
const closeButton = document.createElement("button");
closeButton.type = "button";
closeButton.className = "site-sign-in-close";
closeButton.setAttribute("aria-label", "Close sign-in dialog");
closeButton.textContent = "×";
closeButton.addEventListener("click", () => signInDialog.close());
dialogHeader.append(dialogTitle, closeButton);

const dialogDescription = document.createElement("p");
dialogDescription.id = "site-sign-in-description";
dialogDescription.textContent = "Signing in will grant access to add/edit entries for certain forms. At this time, only users that Jonathan has authorized can sign in. After talking to Jonathan, you can enter your email address to get a temporary sign-in link sent to you.";

const signInForm = document.createElement("form");
signInForm.className = "site-sign-in-form";
const emailLabel = document.createElement("label");
emailLabel.htmlFor = "site-sign-in-email";
emailLabel.textContent = "Authorized Email Address";
const emailInput = document.createElement("input");
emailInput.id = "site-sign-in-email";
emailInput.name = "email";
emailInput.type = "email";
emailInput.autocomplete = "email";
emailInput.required = true;
const submitButton = document.createElement("button");
submitButton.type = "submit";
submitButton.textContent = "Email me a sign-in link";
const signInStatus = document.createElement("p");
signInStatus.className = "site-sign-in-status";
signInStatus.setAttribute("role", "status");
signInStatus.setAttribute("aria-live", "polite");
signInForm.append(emailLabel, emailInput, submitButton, signInStatus);
signInDialog.append(dialogHeader, dialogDescription, signInForm);
document.body.appendChild(signInDialog);

const signOutDialog = document.createElement("dialog");
signOutDialog.className = "site-sign-out-dialog";
signOutDialog.setAttribute("aria-labelledby", "site-sign-out-title");
signOutDialog.setAttribute("aria-describedby", "site-sign-out-description");
const signOutTitle = document.createElement("h2");
signOutTitle.id = "site-sign-out-title";
signOutTitle.textContent = "Sign out?";
const signOutDescription = document.createElement("p");
signOutDescription.id = "site-sign-out-description";
signOutDescription.textContent = "If you sign out, you will need to get another one-time sign-in link to access editing abilities.";
const signOutStatus = document.createElement("p");
signOutStatus.className = "site-sign-out-status";
signOutStatus.setAttribute("role", "status");
signOutStatus.setAttribute("aria-live", "polite");
const signOutActions = document.createElement("div");
signOutActions.className = "site-sign-out-actions";
const confirmSignOutButton = document.createElement("button");
confirmSignOutButton.type = "button";
confirmSignOutButton.className = "site-sign-out-confirm";
confirmSignOutButton.textContent = "Sign out";
const cancelSignOutButton = document.createElement("button");
cancelSignOutButton.type = "button";
cancelSignOutButton.className = "site-sign-out-cancel";
cancelSignOutButton.textContent = "Cancel";
cancelSignOutButton.addEventListener("click", () => signOutDialog.close());
signOutActions.append(confirmSignOutButton, cancelSignOutButton);
signOutDialog.append(signOutTitle, signOutDescription, signOutStatus, signOutActions);
document.body.appendChild(signOutDialog);

function enableDialogInteractions(dialog) {
    if (dialog.dataset.siteDialogInteractions === "enabled") {
        return;
    }

    const dragHandle = dialog.querySelector(
        ".recipe-editor-heading, .game-dialog-heading, .site-sign-in-dialog-header, header, h2",
    );
    if (!dragHandle) {
        return;
    }

    dialog.dataset.siteDialogInteractions = "enabled";
    dragHandle.classList.add("site-dialog-drag-handle");
    dragHandle.title = "Drag here to move this dialog";

    dragHandle.addEventListener("pointerdown", (event) => {
        if (event.button !== 0 || !dialog.open || !(event.target instanceof Element)) {
            return;
        }
        if (event.target.closest("button, a, input, select, textarea, [contenteditable='true']")) {
            return;
        }

        const bounds = dialog.getBoundingClientRect();
        const viewport = window.visualViewport;
        const viewportWidth = viewport?.width ?? window.innerWidth;
        const viewportHeight = viewport?.height ?? window.innerHeight;
        const viewportLeft = viewport?.offsetLeft ?? 0;
        const viewportTop = viewport?.offsetTop ?? 0;
        const pointerOffsetX = event.clientX - bounds.left;
        const pointerOffsetY = event.clientY - bounds.top;
        dialog.style.position = "fixed";
        dialog.style.inset = "auto";
        dialog.style.margin = "0";
        dialog.style.transform = "none";
        dialog.style.left = `${bounds.left}px`;
        dialog.style.top = `${bounds.top}px`;
        dragHandle.classList.add("is-dragging");
        event.preventDefault();
        dragHandle.setPointerCapture(event.pointerId);

        function moveDialog(moveEvent) {
            const minLeft = viewportLeft + 8;
            const minTop = viewportTop + 8;
            const maxLeft = Math.max(minLeft, viewportLeft + viewportWidth - bounds.width - 8);
            const maxTop = Math.max(minTop, viewportTop + viewportHeight - bounds.height - 8);
            const left = Math.min(maxLeft, Math.max(minLeft, moveEvent.clientX - pointerOffsetX));
            const top = Math.min(maxTop, Math.max(minTop, moveEvent.clientY - pointerOffsetY));
            dialog.style.left = `${left}px`;
            dialog.style.top = `${top}px`;
        }

        function stopDragging() {
            dragHandle.classList.remove("is-dragging");
            dragHandle.removeEventListener("pointermove", moveDialog);
            dragHandle.removeEventListener("pointerup", stopDragging);
            dragHandle.removeEventListener("pointercancel", stopDragging);
        }

        dragHandle.addEventListener("pointermove", moveDialog);
        dragHandle.addEventListener("pointerup", stopDragging);
        dragHandle.addEventListener("pointercancel", stopDragging);
    });
}

function fitDialogToViewport(dialog) {
    if (!dialog.open) {
        return;
    }

    const viewport = window.visualViewport;
    const viewportWidth = viewport?.width ?? window.innerWidth;
    const viewportHeight = viewport?.height ?? window.innerHeight;
    const viewportLeft = viewport?.offsetLeft ?? 0;
    const viewportTop = viewport?.offsetTop ?? 0;
    const availableWidth = Math.max(1, viewportWidth - 32);
    const availableHeight = Math.max(1, viewportHeight - 32);
    dialog.style.minWidth = `${Math.min(280, availableWidth)}px`;
    dialog.style.minHeight = `${Math.min(140, availableHeight)}px`;
    dialog.style.maxWidth = `${availableWidth}px`;
    dialog.style.maxHeight = `${availableHeight}px`;

    const bounds = dialog.getBoundingClientRect();
    const minLeft = viewportLeft + 8;
    const minTop = viewportTop + 8;
    const maxLeft = Math.max(minLeft, viewportLeft + viewportWidth - bounds.width - 8);
    const maxTop = Math.max(minTop, viewportTop + viewportHeight - bounds.height - 8);
    dialog.style.position = "fixed";
    dialog.style.inset = "auto";
    dialog.style.margin = "0";
    dialog.style.transform = "none";
    dialog.style.left = `${Math.min(maxLeft, Math.max(minLeft, bounds.left))}px`;
    dialog.style.top = `${Math.min(maxTop, Math.max(minTop, bounds.top))}px`;
}

function fitOpenDialogsToViewport() {
    document.querySelectorAll("dialog[open]").forEach(fitDialogToViewport);
}

document.querySelectorAll("dialog").forEach((dialog) => {
    enableDialogInteractions(dialog);
    fitDialogToViewport(dialog);
});
const dialogObserver = new MutationObserver((mutations) => {
    mutations.forEach((mutation) => {
        if (mutation.type === "attributes" && mutation.target instanceof HTMLDialogElement) {
            fitDialogToViewport(mutation.target);
        }
        mutation.addedNodes.forEach((node) => {
            if (node instanceof HTMLDialogElement) {
                enableDialogInteractions(node);
                fitDialogToViewport(node);
            } else if (node instanceof Element) {
                node.querySelectorAll("dialog").forEach((dialog) => {
                    enableDialogInteractions(dialog);
                    fitDialogToViewport(dialog);
                });
            }
        });
    });
});
dialogObserver.observe(document.body, {
    attributes: true,
    attributeFilter: ["open"],
    childList: true,
    subtree: true,
});

window.addEventListener("resize", fitOpenDialogsToViewport, { passive: true });
window.visualViewport?.addEventListener("resize", fitOpenDialogsToViewport, { passive: true });

const accountStatus = document.createElement("p");
accountStatus.className = "visually-hidden";
accountStatus.setAttribute("role", "status");
accountStatus.setAttribute("aria-live", "polite");
document.body.appendChild(accountStatus);

document.querySelectorAll("[data-site-sign-in-open]").forEach((link) => {
    link.addEventListener("click", async (event) => {
        event.preventDefault();
        if (currentUser && headerAccountActions.some((account) => account.link === link)) {
            signOutStatus.textContent = "";
            signOutDialog.showModal();
            return;
        }

        signInDialog.showModal();
        emailInput.focus();
    });
});

confirmSignOutButton.addEventListener("click", async () => {
    if (isSigningOut) {
        return;
    }

    isSigningOut = true;
    confirmSignOutButton.disabled = true;
    cancelSignOutButton.disabled = true;
    signOutStatus.textContent = "Signing out...";
    try {
        const { getSupabaseClient } = await import("./supabase-client.js");
        const supabase = getSupabaseClient();
        if (!supabase) {
            throw new Error("Sign-out is unavailable, database not connected.");
        }

        const { error } = await supabase.auth.signOut();
        if (error) {
            throw error;
        }
        signOutDialog.close();
        accountStatus.textContent = "You have been signed out.";
    } catch (error) {
        signOutStatus.textContent = `Could not sign out: ${error.message}`;
    } finally {
        isSigningOut = false;
        confirmSignOutButton.disabled = false;
        cancelSignOutButton.disabled = false;
    }
});

signInForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    submitButton.disabled = true;
    signInStatus.textContent = "Sending sign-in link...";

    try {
        const { getSupabaseClient } = await import("./supabase-client.js");
        const supabase = getSupabaseClient();
        if (!supabase) {
            signInStatus.textContent = "Sign-in is unavailable, database not connected.";
            return;
        }

        const { error } = await supabase.auth.signInWithOtp({
            email: emailInput.value.trim(),
            options: {
                shouldCreateUser: false,
                emailRedirectTo: window.location.href.split("#")[0],
            },
        });

        signInStatus.textContent = error
            ? `Unable to send sign-in link to un-authorized email.`
            : "If email is authorized, a sign-in link is on its way. The email will be from 'Supabase Auth'.";
    } catch (error) {
        signInStatus.textContent = `Error sending sign-in link: ${error.message}`;
    } finally {
        submitButton.disabled = false;
    }
});

void import("./supabase-client.js")
    .then(({ getSupabaseClient }) => {
        const supabase = getSupabaseClient();
        supabase?.auth.onAuthStateChange((event, session) => {
            updateAccountLinks(session?.user ?? null);
            if (event === "SIGNED_OUT") {
                accountStatus.textContent = "You have been signed out.";
            }
        });
    })
    .catch((error) => {
        console.error("Could not initialize database sign-in monitoring.", error);
    });
