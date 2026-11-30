import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./supabase-config.js";

const ACCESS_STORAGE_KEY = "siteDevToolsAccessExpiresAt";
const ACCESS_DURATION_MS = 15 * 60 * 1000;
const MAX_PASSWORD_LENGTH = 256;

function initializeDevTools() {
    const footerLink = document.querySelector(".site-footer-dev-tools-link");
    if (!footerLink) {
        return;
    }

    const dialog = document.createElement("dialog");
    dialog.id = "dev-tools-dialog";
    dialog.className = "site-dev-tools-dialog";
    dialog.setAttribute("aria-labelledby", "dev-tools-dialog-title");

    const heading = document.createElement("h2");
    heading.id = "dev-tools-dialog-title";
    heading.textContent = "Dev tools";

    const form = document.createElement("form");
    const label = document.createElement("label");
    label.htmlFor = "dev-tools-password";
    label.textContent = "Password";

    const passwordInput = document.createElement("input");
    passwordInput.id = "dev-tools-password";
    passwordInput.name = "password";
    passwordInput.type = "password";
    passwordInput.autocomplete = "off";
    passwordInput.maxLength = MAX_PASSWORD_LENGTH;
    passwordInput.required = true;

    const submitButton = document.createElement("button");
    submitButton.type = "submit";
    submitButton.textContent = "Unlock";

    const status = document.createElement("p");
    status.className = "site-dev-tools-status";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");

    const closeButton = document.createElement("button");
    closeButton.className = "site-dev-tools-close";
    closeButton.type = "button";
    closeButton.textContent = "Close";

    form.append(label, passwordInput, submitButton);
    dialog.append(heading, form, status, closeButton);
    document.body.appendChild(dialog);

    function clearAccess(expired) {
        window.devToolsEnabled = false;
        sessionStorage.removeItem(ACCESS_STORAGE_KEY);
        form.hidden = false;
        status.textContent = expired ? "Dev tools access expired. Please sign in again." : "";
        passwordInput.value = "";
    }

    let expiryTimer;
    function setAccess(expiresAt) {
        window.devToolsEnabled = expiresAt > Date.now();
        if (!window.devToolsEnabled) {
            clearAccess(true);
            return;
        }

        clearTimeout(expiryTimer);
        expiryTimer = setTimeout(() => clearAccess(true), expiresAt - Date.now());
        form.hidden = true;
        status.textContent = "Dev tools enabled for 15 minutes in this tab.";
    }

    const storedExpiry = Number(sessionStorage.getItem(ACCESS_STORAGE_KEY));
    if (Number.isFinite(storedExpiry) && storedExpiry > Date.now()) {
        setAccess(storedExpiry);
    } else {
        clearAccess(false);
    }

    footerLink.addEventListener("click", (event) => {
        event.preventDefault();
        if (window.devToolsEnabled) {
            status.textContent = "Dev tools enabled for 15 minutes in this tab.";
            form.hidden = true;
        } else {
            status.textContent = "";
            form.hidden = false;
        }
        dialog.showModal();
        if (!window.devToolsEnabled) {
            passwordInput.focus();
        }
    });

    closeButton.addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", (event) => {
        if (event.target === dialog) {
            dialog.close();
        }
    });

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        submitButton.disabled = true;
        status.textContent = "Checking password...";

        let response;
        try {
            response = await fetch(`${SUPABASE_URL}/functions/v1/dev-tools-auth`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    apikey: SUPABASE_PUBLISHABLE_KEY,
                },
                body: JSON.stringify({ password: passwordInput.value }),
            });
        } catch {
            status.textContent = "Could not reach the sign-in service. Please try again.";
            submitButton.disabled = false;
            passwordInput.value = "";
            return;
        }

        try {
            if (response.status === 204) {
                const expiresAt = Date.now() + ACCESS_DURATION_MS;
                try {
                    sessionStorage.setItem(ACCESS_STORAGE_KEY, String(expiresAt));
                } catch {
                    status.textContent = "Sign-in succeeded, but this tab cannot store temporary access.";
                    return;
                }
                setAccess(expiresAt);
                return;
            }

            status.textContent = response.status === 401
                ? "That password was not accepted."
                : "Could not verify the password. Please try again.";
        } finally {
            passwordInput.value = "";
            submitButton.disabled = false;
        }
    });
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initializeDevTools, { once: true });
} else {
    initializeDevTools();
}
