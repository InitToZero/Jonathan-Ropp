import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./supabase-config.js";
import { getSupabaseClient } from "./supabase-client.js";
import {
    createReadOnlyRichTextEditor,
    createRichTextEditor,
    getRichTextDelta,
    hasRichTextContent,
    hasRichTextEmbeds,
    setReadOnlyRichText,
    toRichTextDelta,
} from "./rich-text.js";

const GAME_TABLE = "tbl_game_rules";
const GAME_COLUMNS = "uid_primary_key,txt_title,txt_number_of_players,txt_estimated_game_time,txt_description,jsb_materials,jsb_rules,uid_created_by,tmz_created_at,tmz_updated_at,bool_active";

const statusMessage = document.querySelector("#game-rules-status");
const gameGrid = document.querySelector("#game-grid");
const detailDialog = document.querySelector("#game-detail-dialog");
const editorDialog = document.querySelector("#game-editor-dialog");
const gameForm = document.querySelector("#game-form");
const formStatus = document.querySelector("#game-form-status");
const newGameButton = document.querySelector("#new-game-button");
const editGameButton = document.querySelector("#edit-game-button");
const fields = {
    id: document.querySelector("#game-id"),
    title: document.querySelector("#game-title"),
    players: document.querySelector("#game-players"),
    time: document.querySelector("#game-time"),
    description: document.querySelector("#game-description"),
    materials: document.querySelector("#game-materials"),
    rules: document.querySelector("#game-rules"),
};

const hasConfiguration = SUPABASE_URL.startsWith("https://")
    && SUPABASE_PUBLISHABLE_KEY !== "YOUR_SUPABASE_PUBLISHABLE_KEY";

if (!hasConfiguration) {
    statusMessage.textContent = "Add your Supabase project URL and publishable key in JavaScript/supabase-config.js to connect game rules.";
    gameGrid.replaceChildren(makeMessage("The game library is not connected yet."));
} else if (typeof window.Quill !== "function") {
    statusMessage.textContent = "Could not load the rich-text editor. Reload the page to try again.";
    gameGrid.replaceChildren(makeMessage("The game library could not be loaded."));
} else {
    const supabase = getSupabaseClient();
    const materialsEditor = createRichTextEditor(fields.materials, "materials");
    const rulesEditor = createRichTextEditor(fields.rules, "rules");
    const detailMaterialsEditor = createReadOnlyRichTextEditor(
        document.querySelector("#game-detail-materials"),
        "Game materials",
    );
    const detailRulesEditor = createReadOnlyRichTextEditor(
        document.querySelector("#game-detail-rules"),
        "Game rules",
    );
    let games = [];
    let selectedGameId = null;
    let currentUser = null;

    gameForm.addEventListener("submit", saveGame);
    newGameButton.addEventListener("click", startNewGame);
    editGameButton.addEventListener("click", startEditGame);
    document.querySelector("#close-game-detail").addEventListener("click", () => detailDialog.close());
    document.querySelector("#close-game-editor").addEventListener("click", () => editorDialog.close());
    document.querySelector("#cancel-game-editor").addEventListener("click", () => editorDialog.close());
    editorDialog.addEventListener("close", resetGameForm);

    initialize();

    async function initialize() {
        supabase.auth.onAuthStateChange((event, session) => {
            currentUser = session?.user ?? null;
            updateSessionView();
            if (event !== "TOKEN_REFRESHED") {
                setTimeout(() => {
                    void loadGames();
                }, 0);
            }
        });

        const { data, error } = await supabase.auth.getSession();
        if (error) {
            const message = `Could not check sign-in status: ${error.message}`;
            statusMessage.textContent = message;
            gameGrid.replaceChildren(makeMessage(message));
            return;
        }

        currentUser = data.session?.user ?? null;
        updateSessionView();
        await loadGames();
    }

    function updateSessionView() {
        const signedIn = currentUser !== null;
        newGameButton.hidden = !signedIn;
        editGameButton.hidden = !signedIn || !selectedGameId;
        if (!signedIn && editorDialog.open) {
            editorDialog.close();
        }
        statusMessage.textContent = signedIn
            ? "You can add or edit games while signed in."
            : "Game rules are available to everyone.";
    }

    async function loadGames() {
        gameGrid.replaceChildren(makeMessage("Loading games..."));
        const { data, error } = await supabase
            .from(GAME_TABLE)
            .select(GAME_COLUMNS)
            .eq("bool_active", true)
            .order("txt_title", { ascending: true });

        if (error) {
            const message = `Could not load game rules: ${error.message}`;
            gameGrid.replaceChildren(makeMessage(message));
            statusMessage.textContent = message;
            return;
        }

        games = data;
        if (selectedGameId && !games.some((game) => game.uid_primary_key === selectedGameId)) {
            selectedGameId = null;
            if (detailDialog.open) {
                detailDialog.close();
            }
        }
        if (games.length === 0) {
            gameGrid.replaceChildren(makeMessage("No games have been added yet."));
            statusMessage.textContent = currentUser
                ? "No games yet. Add the first game to the collection."
                : "No games have been added yet.";
            return;
        }

        renderGameCards();
    }

    function renderGameCards() {
        gameGrid.replaceChildren();
        games.forEach((game) => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "game-card";
            button.setAttribute("aria-haspopup", "dialog");

            const title = document.createElement("span");
            title.className = "game-card-title";
            title.textContent = game.txt_title;

            const metadata = document.createElement("span");
            metadata.className = "game-card-meta";
            metadata.append(
                makeCardMetaField("Players", game.txt_number_of_players),
                makeCardMetaField("Play time", game.txt_estimated_game_time),
            );
            button.append(title, metadata);
            button.addEventListener("click", () => showGameDetails(game));
            gameGrid.append(button);
        });
    }

    function showGameDetails(game) {
        selectedGameId = game.uid_primary_key;
        document.querySelector("#game-detail-title").textContent = game.txt_title;
        setOptionalText("#game-detail-description", game.txt_description);
        const metadata = document.querySelector("#game-detail-meta");
        metadata.replaceChildren(
            makeMetaField("Players", game.txt_number_of_players),
            makeMetaField("Estimated time", game.txt_estimated_game_time),
        );
        setReadOnlyRichText(detailMaterialsEditor, game.jsb_materials, "bullet", "No special materials listed.");
        setReadOnlyRichText(detailRulesEditor, game.jsb_rules, "ordered", "No rules have been added yet.");
        editGameButton.hidden = !currentUser;
        if (!detailDialog.open) {
            detailDialog.showModal();
        }
    }

    async function saveGame(event) {
        event.preventDefault();
        if (!currentUser) {
            formStatus.textContent = "Sign in with an authorized account before saving.";
            return;
        }

        const materials = getRichTextDelta(materialsEditor);
        const rules = getRichTextDelta(rulesEditor);
        if (hasRichTextEmbeds(materials) || hasRichTextEmbeds(rules)) {
            formStatus.textContent = "Remove embedded images or other media before saving.";
            return;
        }
        if (!hasRichTextContent(rules)) {
            formStatus.textContent = "Add at least one rule before saving.";
            rulesEditor.focus();
            return;
        }

        formStatus.textContent = "Saving game...";
        const gameData = {
            txt_title: fields.title.value.trim(),
            txt_number_of_players: fields.players.value.trim(),
            txt_estimated_game_time: fields.time.value.trim(),
            txt_description: fields.description.value.trim(),
            jsb_materials: materials,
            jsb_rules: rules,
        };
        const gameId = fields.id.value;
        const query = gameId
            ? supabase.from(GAME_TABLE).update(gameData).eq("uid_primary_key", gameId).select("uid_primary_key").single()
            : supabase.from(GAME_TABLE).insert({
                ...gameData,
                uid_created_by: currentUser.id,
                bool_active: true,
            }).select("uid_primary_key").single();

        try {
            const { data, error } = await query;
            if (error) {
                throw error;
            }

            selectedGameId = data.uid_primary_key;
            formStatus.textContent = "Game saved.";
            statusMessage.textContent = "Game saved.";
            editorDialog.close();
            await loadGames();
            const savedGame = games.find((game) => game.uid_primary_key === selectedGameId);
            if (savedGame) {
                showGameDetails(savedGame);
            }
        } catch (error) {
            formStatus.textContent = `Could not save game: ${error.message}`;
        }
    }

    function startNewGame() {
        gameForm.reset();
        fields.id.value = "";
        materialsEditor.setContents(toRichTextDelta(null));
        rulesEditor.setContents(toRichTextDelta(null));
        formStatus.textContent = "";
        document.querySelector("#game-editor-title").textContent = "Add a game";
        editorDialog.showModal();
        fields.title.focus();
    }

    function startEditGame() {
        const game = games.find((item) => item.uid_primary_key === selectedGameId);
        if (!game) {
            statusMessage.textContent = "That game is no longer available to edit.";
            detailDialog.close();
            return;
        }
        fields.id.value = game.uid_primary_key;
        fields.title.value = game.txt_title;
        fields.players.value = game.txt_number_of_players;
        fields.time.value = game.txt_estimated_game_time;
        fields.description.value = game.txt_description ?? "";
        materialsEditor.setContents(toRichTextDelta(game.jsb_materials, "bullet"));
        rulesEditor.setContents(toRichTextDelta(game.jsb_rules, "ordered"));
        formStatus.textContent = "";
        document.querySelector("#game-editor-title").textContent = "Edit game";
        detailDialog.close();
        editorDialog.showModal();
        fields.title.focus();
    }

    function resetGameForm() {
        gameForm.reset();
        fields.id.value = "";
        materialsEditor.setContents(toRichTextDelta(null));
        rulesEditor.setContents(toRichTextDelta(null));
        formStatus.textContent = "";
    }
}

function makeMessage(text) {
    const message = document.createElement("p");
    message.className = "game-grid-message";
    message.textContent = text;
    return message;
}

function makeMetaField(label, value) {
    const wrapper = document.createElement("div");
    const term = document.createElement("dt");
    const description = document.createElement("dd");
    term.textContent = label;
    description.textContent = value || "Not specified";
    wrapper.append(term, description);
    return wrapper;
}

function makeCardMetaField(label, value) {
    const item = document.createElement("span");
    item.className = "game-card-meta-item";
    const name = document.createElement("span");
    const content = document.createElement("span");
    name.className = "game-card-meta-label";
    name.textContent = `${label}:`;
    content.textContent = value || "Not specified";
    item.append(name, content);
    return item;
}

function setOptionalText(selector, value) {
    const element = document.querySelector(selector);
    element.textContent = value ?? "";
    element.hidden = !value;
}
