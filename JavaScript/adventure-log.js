import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./supabase-config.js";
import { getSupabaseClient } from "./supabase-client.js";
import {
    createReadOnlyRichTextEditor,
    createRichTextEditor,
    getRichTextDelta,
    getRichTextText,
    hasRichTextContent,
    hasRichTextEmbeds,
    setReadOnlyRichText,
    toRichTextDelta,
} from "./rich-text.js";

const POST_TABLE = "tbl_adventure_posts";
const PUBLIC_POST_COLUMNS = "uid_primary_key,txt_title,txt_location,txt_summary,txt_content,jsb_content,dte_start_date,dte_end_date,txt_photo_path,tmz_created_at,tmz_updated_at,bool_active";
const AUTHOR_POST_COLUMNS = `${PUBLIC_POST_COLUMNS},uid_updated_by`;
const LEGACY_PUBLIC_POST_COLUMNS = "uid_primary_key,txt_title,txt_location,txt_summary,txt_content,dte_start_date,dte_end_date,txt_photo_path,tmz_created_at,tmz_updated_at,bool_active";
const LEGACY_AUTHOR_POST_COLUMNS = `${LEGACY_PUBLIC_POST_COLUMNS},uid_updated_by`;
const PHOTO_BUCKET = "adventure-photos";
const MAX_PHOTO_SIZE = 5 * 1024 * 1024;
const MAX_STORY_LENGTH = 50000;
const PHOTO_EXTENSIONS = new Map([
    ["image/jpeg", "jpg"],
    ["image/png", "png"],
    ["image/webp", "webp"],
]);

const statusMessage = document.querySelector("#adventure-status");
const formStatus = document.querySelector("#adventure-form-status");
const sessionActions = document.querySelector("#adventure-session-actions");
const editButton = document.querySelector("#adventure-edit-button");
const editPrompt = document.querySelector("#adventure-edit-prompt");
const editor = document.querySelector("#adventure-editor");
const postForm = document.querySelector("#adventure-form");
const postList = document.querySelector("#adventure-list");
const postStory = document.querySelector("#adventure-story");
const newPostButton = document.querySelector("#new-adventure-button");
const fields = {
    id: document.querySelector("#adventure-id"),
    title: document.querySelector("#adventure-post-title"),
    location: document.querySelector("#adventure-location"),
    startDate: document.querySelector("#adventure-start-date"),
    endDate: document.querySelector("#adventure-end-date"),
    summary: document.querySelector("#adventure-summary"),
    content: document.querySelector("#adventure-content"),
    photo: document.querySelector("#adventure-photo"),
    published: document.querySelector("#adventure-published"),
};

const hasConfiguration = SUPABASE_URL.startsWith("https://")
    && SUPABASE_PUBLISHABLE_KEY !== "YOUR_SUPABASE_PUBLISHABLE_KEY";

if (!hasConfiguration) {
    statusMessage.textContent = "Configure Supabase in JavaScript/supabase-config.js to connect the adventure log.";
    editPrompt.hidden = true;
    sessionActions.hidden = true;
    postList.replaceChildren(makeMessageItem("The adventure log is not connected yet."));
} else if (typeof window.Quill !== "function") {
    statusMessage.textContent = "Could not load the rich-text editor. Reload the page to try again.";
    editPrompt.hidden = true;
    sessionActions.hidden = true;
    postList.replaceChildren(makeMessageItem("The adventure log could not be loaded."));
} else {
    const supabase = getSupabaseClient();
    const storyEditor = createRichTextEditor(fields.content, "story");
    let posts = [];
    let selectedPostId = null;
    let currentUser = null;
    let isAdventureAuthor = false;
    let isEditorOpen = false;
    let richContentColumnAvailable = null;

    editButton.addEventListener("click", toggleEditor);
    postForm.addEventListener("submit", savePost);
    newPostButton.addEventListener("click", startNewPost);

    initialize();

    async function initialize() {
        supabase.auth.onAuthStateChange((_event, session) => {
            currentUser = session?.user ?? null;
            setTimeout(() => {
                void refreshPageState();
            }, 0);
        });

        const { data, error } = await supabase.auth.getSession();
        if (error) {
            statusMessage.textContent = `Could not check sign-in status: ${error.message}`;
            return;
        }

        currentUser = data.session?.user ?? null;
        await refreshPageState();
    }

    async function refreshPageState() {
        await updateAccessView();
        await loadPosts();
    }

    async function updateAccessView() {
        const signedIn = currentUser !== null;
        sessionActions.hidden = !signedIn;
        editPrompt.hidden = signedIn;
        isAdventureAuthor = false;
        editButton.hidden = true;
        editor.hidden = true;

        if (!signedIn) {
            isEditorOpen = false;
            editButton.textContent = "Edit";
            editButton.setAttribute("aria-expanded", "false");
            statusMessage.textContent = "Adventures are available to everyone.";
            return;
        }

        const { data, error } = await supabase.rpc("is_adventure_log_admin");
        if (error) {
            isEditorOpen = false;
            statusMessage.textContent = `Could not check author access: ${error.message}`;
            return;
        }

        isAdventureAuthor = data === true;
        if (!isAdventureAuthor) {
            isEditorOpen = false;
        }
        editButton.hidden = !isAdventureAuthor;
        editButton.textContent = isEditorOpen ? "Close editor" : "Edit";
        editButton.setAttribute("aria-expanded", String(isEditorOpen));
        editor.hidden = !isAdventureAuthor || !isEditorOpen;
        statusMessage.textContent = isAdventureAuthor
            ? "You can add and edit adventure stories."
            : "This account is not authorized to add or edit adventure stories.";
    }

    async function loadPosts() {
        postList.replaceChildren(makeMessageItem("Loading adventures..."));
        const columns = richContentColumnAvailable === false
            ? (isAdventureAuthor ? LEGACY_AUTHOR_POST_COLUMNS : LEGACY_PUBLIC_POST_COLUMNS)
            : (isAdventureAuthor ? AUTHOR_POST_COLUMNS : PUBLIC_POST_COLUMNS);
        let result = await selectPosts(columns);

        if (richContentColumnAvailable !== false) {
            if (result.error && isMissingRichContentColumn(result.error)) {
                richContentColumnAvailable = false;
                result = await selectPosts(isAdventureAuthor ? LEGACY_AUTHOR_POST_COLUMNS : LEGACY_PUBLIC_POST_COLUMNS);
            } else if (!result.error) {
                richContentColumnAvailable = true;
            }
        }

        if (result.error) {
            const message = `Could not load adventures: ${result.error.message}`;
            statusMessage.textContent = message;
            postList.replaceChildren(makeMessageItem(message));
            postStory.replaceChildren(makeParagraph(message, "adventure-empty"));
            return;
        }
        if (richContentColumnAvailable === false) {
            statusMessage.textContent = "Stories are loading from the legacy text column. Apply the adventure database migration to enable rich-text editing.";
        }

        posts = result.data;
        if (posts.length === 0) {
            selectedPostId = null;
            postList.replaceChildren(makeMessageItem("No published adventures yet."));
            postStory.replaceChildren(makeParagraph("No adventures have been published yet.", "adventure-empty"));
            return;
        }

        if (!posts.some((post) => post.uid_primary_key === selectedPostId)) {
            selectedPostId = posts[0].uid_primary_key;
        }

        renderPostList();
        renderSelectedPost();
    }

    function selectPosts(columns) {
        return supabase
            .from(POST_TABLE)
            .select(columns)
            .order("dte_start_date", { ascending: false, nullsFirst: false })
            .order("tmz_updated_at", { ascending: false });
    }

    function renderPostList() {
        postList.replaceChildren();
        posts.forEach((post) => {
            const item = document.createElement("li");
            const button = document.createElement("button");
            const title = document.createElement("span");
            const note = document.createElement("span");

            button.type = "button";
            button.className = "adventure-list-button";
            button.setAttribute("aria-pressed", String(post.uid_primary_key === selectedPostId));
            title.textContent = post.txt_title;
            note.className = "adventure-list-note";
            note.textContent = post.dte_start_date
                ? formatDate(post.dte_start_date)
                : post.txt_location || "Adventure";
            button.append(title, note);
            button.addEventListener("click", () => {
                selectedPostId = post.uid_primary_key;
                renderPostList();
                renderSelectedPost();
                if (isAdventureAuthor) {
                    fillForm(post);
                }
            });
            item.append(button);
            postList.append(item);
        });
    }

    function renderSelectedPost() {
        const post = posts.find((item) => item.uid_primary_key === selectedPostId);
        if (!post) {
            postStory.replaceChildren(makeParagraph("Select an adventure to read its story.", "adventure-empty"));
            return;
        }

        const heading = document.createElement("h2");
        heading.textContent = post.txt_title;

        const elements = [];
        if (isAdventureAuthor && !post.bool_active) {
            const draftLabel = document.createElement("p");
            draftLabel.className = "adventure-draft-label";
            draftLabel.textContent = "Draft";
            elements.push(draftLabel);
        }

        const metadata = document.createElement("p");
        metadata.className = "adventure-story-meta";
        const metadataItems = [post.txt_location, formatDateRange(post.dte_start_date, post.dte_end_date)];
        metadata.textContent = metadataItems.filter(Boolean).join(" · ");

        const story = document.createElement("div");
        story.className = "adventure-story-content";
        const storyViewer = createReadOnlyRichTextEditor(story, "Adventure story");
        setReadOnlyRichText(storyViewer, post.jsb_content ?? post.txt_content);

        elements.push(heading, metadata);
        if (post.txt_summary) {
            elements.push(makeParagraph(post.txt_summary, "adventure-story-summary"));
        }
        if (post.txt_photo_path) {
            const photo = document.createElement("img");
            photo.className = "adventure-cover";
            photo.src = supabase.storage.from(PHOTO_BUCKET).getPublicUrl(post.txt_photo_path).data.publicUrl;
            photo.alt = `Cover photo for ${post.txt_title}`;
            photo.loading = "lazy";
            elements.push(photo);
        }
        elements.push(story);
        postStory.replaceChildren(...elements);
    }

    function fillForm(post) {
        fields.id.value = post.uid_primary_key;
        fields.title.value = post.txt_title;
        fields.location.value = post.txt_location ?? "";
        fields.startDate.value = post.dte_start_date ?? "";
        fields.endDate.value = post.dte_end_date ?? "";
        fields.summary.value = post.txt_summary;
        storyEditor.setContents(toRichTextDelta(post.jsb_content ?? post.txt_content));
        fields.photo.value = "";
        fields.published.checked = post.bool_active;
        document.querySelector("#adventure-editor-title").textContent = "Edit story";
        formStatus.textContent = "";
    }

    async function savePost(event) {
        event.preventDefault();
        if (!isAdventureAuthor || !currentUser) {
            formStatus.textContent = "Sign in with the authorized author account before saving.";
            return;
        }
        if (richContentColumnAvailable === false) {
            formStatus.textContent = "Rich-text storage is unavailable. Apply the adventure database migration before saving stories.";
            return;
        }

        const storyDelta = getRichTextDelta(storyEditor);
        const storyText = getRichTextText(storyEditor);
        if (hasRichTextEmbeds(storyDelta)) {
            formStatus.textContent = "Remove embedded images or other media before saving.";
            storyEditor.focus();
            return;
        }
        if (!hasRichTextContent(storyDelta)) {
            formStatus.textContent = "Add story content before saving.";
            storyEditor.focus();
            return;
        }
        if (storyText.length > MAX_STORY_LENGTH) {
            formStatus.textContent = `Keep the story to ${MAX_STORY_LENGTH.toLocaleString()} characters or fewer.`;
            storyEditor.focus();
            return;
        }

        formStatus.textContent = "Saving story...";
        const postId = fields.id.value;
        const existingPost = posts.find((post) => post.uid_primary_key === postId);
        let photoPath = existingPost?.txt_photo_path ?? null;

        try {
            const selectedPhoto = fields.photo.files[0];
            if (selectedPhoto) {
                photoPath = await uploadPhoto(selectedPhoto);
            }

            const postData = {
                txt_title: fields.title.value.trim(),
                txt_location: fields.location.value.trim(),
                txt_summary: fields.summary.value.trim(),
                txt_content: storyText,
                jsb_content: storyDelta,
                dte_start_date: fields.startDate.value || null,
                dte_end_date: fields.endDate.value || null,
                txt_photo_path: photoPath,
                bool_active: fields.published.checked,
            };
            const query = postId
                ? supabase.from(POST_TABLE).update(postData).eq("uid_primary_key", postId).select("uid_primary_key").single()
                : supabase.from(POST_TABLE).insert({
                    ...postData,
                    uid_created_by: currentUser.id,
                }).select("uid_primary_key").single();
            const { data, error } = await query;

            if (error) {
                throw error;
            }

            selectedPostId = data.uid_primary_key;
            postForm.reset();
            fields.id.value = "";
            storyEditor.setContents(toRichTextDelta(null));
            document.querySelector("#adventure-editor-title").textContent = "Add a story";
            formStatus.textContent = "Story saved.";
            await loadPosts();
        } catch (error) {
            formStatus.textContent = `Could not save story: ${error.message}`;
        }
    }

    async function uploadPhoto(file) {
        const extension = PHOTO_EXTENSIONS.get(file.type);
        if (!extension) {
            throw new Error("Choose a JPG, PNG, or WebP image.");
        }
        if (file.size > MAX_PHOTO_SIZE) {
            throw new Error("The photo must be 5 MB or smaller.");
        }

        const path = `adventures/${crypto.randomUUID()}.${extension}`;
        const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(path, file, {
            contentType: file.type,
            upsert: false,
        });
        if (error) {
            throw error;
        }
        return path;
    }

    function startNewPost() {
        postForm.reset();
        fields.id.value = "";
        storyEditor.setContents(toRichTextDelta(null));
        fields.published.checked = true;
        document.querySelector("#adventure-editor-title").textContent = "Add a story";
        formStatus.textContent = "";
        fields.title.focus();
    }

    function toggleEditor() {
        if (!currentUser || !isAdventureAuthor) {
            return;
        }

        isEditorOpen = !isEditorOpen;
        editor.hidden = !isEditorOpen;
        editButton.textContent = isEditorOpen ? "Close editor" : "Edit";
        editButton.setAttribute("aria-expanded", String(isEditorOpen));
        if (isEditorOpen) {
            editor.scrollIntoView({ behavior: "smooth", block: "start" });
        }
    }
}

function isMissingRichContentColumn(error) {
    return error.code === "42703" && error.message?.includes("jsb_content");
}

function formatDate(value) {
    if (!value) {
        return "";
    }
    const [year, month, day] = value.split("-").map(Number);
    return new Intl.DateTimeFormat(undefined, {
        dateStyle: "long",
        timeZone: "UTC",
    }).format(new Date(Date.UTC(year, month - 1, day)));
}

function formatDateRange(startDate, endDate) {
    const start = formatDate(startDate);
    const end = formatDate(endDate);
    if (start && end && start !== end) {
        return `${start} – ${end}`;
    }
    return start || end;
}

function makeParagraph(text, className) {
    const paragraph = document.createElement("p");
    paragraph.textContent = text;
    if (className) {
        paragraph.className = className;
    }
    return paragraph;
}

function makeMessageItem(text) {
    const item = document.createElement("li");
    item.className = "adventure-list-empty";
    item.textContent = text;
    return item;
}
