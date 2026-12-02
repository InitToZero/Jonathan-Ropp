import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./supabase-config.js";

const hasConfiguration = SUPABASE_URL.startsWith("https://")
    && SUPABASE_PUBLISHABLE_KEY !== "YOUR_SUPABASE_PUBLISHABLE_KEY";
const IDLE_TIMEOUT_MS = 12 * 60 * 60 * 1000;
const ACTIVITY_STORAGE_KEY = `site-auth-last-activity:${SUPABASE_URL}`;
const ACTIVITY_STORAGE_INTERVAL_MS = 5 * 1000;

let supabase;

export function getSupabaseClient() {
    if (!hasConfiguration) {
        return null;
    }

    if (!supabase) {
        supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
        monitorIdleSignOut(supabase);
    }
    return supabase;
}

function monitorIdleSignOut(client) {
    let signedIn = false;
    let signingOut = false;
    let timeoutId = null;
    let lastActivityAt = 0;
    let lastPersistedActivityAt = 0;
    let lastActivityEventAt = 0;
    let storageWarningLogged = false;

    function reportStorageError(error) {
        if (!storageWarningLogged) {
            console.error("Could not persist the sign-in idle timer.", error);
            storageWarningLogged = true;
        }
    }

    function readLastActivity() {
        let storedActivityAt = 0;
        try {
            storedActivityAt = Number(window.localStorage.getItem(ACTIVITY_STORAGE_KEY));
        } catch (error) {
            reportStorageError(error);
        }

        return Math.max(
            lastActivityAt,
            Number.isFinite(storedActivityAt) ? storedActivityAt : 0,
        );
    }

    function persistActivity(timestamp) {
        lastActivityAt = timestamp;
        lastPersistedActivityAt = timestamp;
        try {
            window.localStorage.setItem(ACTIVITY_STORAGE_KEY, String(timestamp));
        } catch (error) {
            reportStorageError(error);
        }
    }

    function clearIdleTracking() {
        signedIn = false;
        signingOut = false;
        lastActivityAt = 0;
        lastPersistedActivityAt = 0;
        window.clearTimeout(timeoutId);
        timeoutId = null;
        try {
            window.localStorage.removeItem(ACTIVITY_STORAGE_KEY);
        } catch (error) {
            reportStorageError(error);
        }
    }

    function scheduleIdleCheck() {
        window.clearTimeout(timeoutId);
        timeoutId = null;
        if (!signedIn || signingOut) {
            return;
        }

        const remainingMs = IDLE_TIMEOUT_MS - (Date.now() - readLastActivity());
        if (remainingMs <= 0) {
            void signOutForInactivity();
            return;
        }
        timeoutId = window.setTimeout(checkIdleTimeout, remainingMs);
    }

    function checkIdleTimeout() {
        timeoutId = null;
        if (!signedIn || signingOut) {
            return;
        }
        scheduleIdleCheck();
    }

    async function signOutForInactivity() {
        if (!signedIn || signingOut) {
            return;
        }

        signingOut = true;
        try {
            const { error } = await client.auth.signOut();
            if (error) {
                throw error;
            }
            clearIdleTracking();
            const aboutUrl = new URL("about.html", window.location.href);
            if (window.location.pathname !== aboutUrl.pathname) {
                window.location.assign(aboutUrl.href);
            }
        } catch (error) {
            console.error("Could not sign out after 12 hours of inactivity.", error);
            signingOut = false;
            timeoutId = window.setTimeout(() => {
                timeoutId = null;
                void signOutForInactivity();
            }, 60 * 1000);
        }
    }

    function recordActivity() {
        if (!signedIn || signingOut) {
            return;
        }

        const now = Date.now();
        if (now - lastActivityEventAt < 1000) {
            return;
        }
        lastActivityEventAt = now;

        if (now - readLastActivity() >= IDLE_TIMEOUT_MS) {
            void signOutForInactivity();
            return;
        }

        lastActivityAt = now;
        if (now - lastPersistedActivityAt >= ACTIVITY_STORAGE_INTERVAL_MS) {
            persistActivity(now);
        }
    }

    function resumeIdleCheck() {
        if (document.visibilityState === "visible") {
            checkIdleTimeout();
        }
    }

    window.addEventListener("pointerdown", recordActivity, { passive: true });
    window.addEventListener("keydown", recordActivity);
    window.addEventListener("mousemove", recordActivity, { passive: true });
    window.addEventListener("scroll", recordActivity, { passive: true });
    window.addEventListener("touchstart", recordActivity, { passive: true });
    document.addEventListener("visibilitychange", resumeIdleCheck);
    window.addEventListener("storage", (event) => {
        if (event.key !== ACTIVITY_STORAGE_KEY || !signedIn || !event.newValue) {
            return;
        }
        const activityAt = Number(event.newValue);
        if (Number.isFinite(activityAt)) {
            lastActivityAt = Math.max(lastActivityAt, activityAt);
            scheduleIdleCheck();
        }
    });

    client.auth.onAuthStateChange((event, session) => {
        window.setTimeout(() => {
            if (!session) {
                clearIdleTracking();
                return;
            }

            signedIn = true;
            signingOut = false;
            if (event === "SIGNED_IN") {
                persistActivity(Date.now());
            } else {
                const lastActivity = readLastActivity();
                if (lastActivity === 0) {
                    persistActivity(Date.now());
                } else {
                    lastActivityAt = lastActivity;
                    lastPersistedActivityAt = lastActivity;
                }
            }
            scheduleIdleCheck();
        }, 0);
    });
}
