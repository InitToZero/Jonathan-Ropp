import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./supabase-config.js";
import { getSupabaseClient } from "./supabase-client.js";

const RECIPE_TABLE = "tbl_recipes";
const RECIPE_COLUMNS = "uid_primary_key,txt_title,txt_description,txt_chef,txt_servings,jsb_ingredients,jsb_directions,jsb_notes,txt_photo_path,uid_created_by,tmz_created_at,uid_updated_by,tmz_updated_at,bool_active";
const PHOTO_BUCKET = "recipe-photos";
const MAX_PHOTO_SIZE = 5 * 1024 * 1024;
const ALLOWED_PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
// Marker records share the existing JSON string arrays with list items.
const RECIPE_SUBSECTION_MARKER = "__recipe_subsection_v1__:";

const statusMessage = document.querySelector("#recipe-status");
const formStatus = document.querySelector("#form-status");
const editPrompt = document.querySelector("#recipe-edit-prompt");
const recipeEditor = document.querySelector("#recipe-editor");
const recipeForm = document.querySelector("#recipe-form");
const recipeList = document.querySelector("#recipe-list");
const recipeCard = document.querySelector("#recipe-card");
const newRecipeButton = document.querySelector("#new-recipe-button");
const cancelRecipeButton = document.querySelector("#cancel-recipe-button");
const formFields = {
    id: document.querySelector("#recipe-id"),
    title: document.querySelector("#recipe-name"),
    description: document.querySelector("#recipe-description"),
    chef: document.querySelector("#recipe-chef"),
    servings: document.querySelector("#recipe-servings"),
    ingredients: document.querySelector("#recipe-ingredients-sections"),
    directions: document.querySelector("#recipe-directions-sections"),
    notes: document.querySelector("#recipe-notes"),
    photo: document.querySelector("#recipe-photo"),
};

const hasConfiguration = SUPABASE_URL.startsWith("https://")
    && SUPABASE_PUBLISHABLE_KEY !== "YOUR_SUPABASE_PUBLISHABLE_KEY";

if (!hasConfiguration) {
    statusMessage.textContent = "Add your Supabase project URL and publishable key in JavaScript/supabase-config.js to connect recipes.";
    editPrompt.hidden = true;
    recipeList.replaceChildren(makeMessageItem("Recipe list is not connected yet."));
} else {
    const supabase = getSupabaseClient();
    let recipes = [];
    let selectedRecipeId = null;
    let currentUser = null;

    recipeForm.addEventListener("submit", saveRecipe);
    newRecipeButton.addEventListener("click", startNewRecipe);
    cancelRecipeButton.addEventListener("click", closeRecipeEditor);
    recipeEditor.addEventListener("close", resetRecipeForm);
    document.querySelector("#add-ingredient-subsection").addEventListener("click", () => {
        addSubsection(formFields.ingredients, "Ingredients");
    });
    document.querySelector("#add-direction-subsection").addEventListener("click", () => {
        addSubsection(formFields.directions, "Directions");
    });

    resetSubsectionForms();
    initialize();

    async function initialize() {
        supabase.auth.onAuthStateChange((event, session) => {
            currentUser = session?.user ?? null;
            updateSessionView();
            if (event !== "TOKEN_REFRESHED") {
                setTimeout(() => {
                    void loadRecipes();
                }, 0);
            }
        });

        const { data, error } = await supabase.auth.getSession();
        if (error) {
            statusMessage.textContent = `Could not check sign-in status: ${error.message}`;
            return;
        }

        currentUser = data.session?.user ?? null;
        updateSessionView();
        await loadRecipes();
    }

    function updateSessionView() {
        const signedIn = currentUser !== null;
        newRecipeButton.hidden = !signedIn;
        editPrompt.hidden = signedIn;
        if (!signedIn) {
            if (recipeEditor.open) {
                closeRecipeEditor();
            }
        }
        statusMessage.textContent = signedIn
            ? "You can add or edit recipes while signed in."
            : "Recipes are available to everyone.";
    }

    async function loadRecipes() {
        recipeList.replaceChildren(makeMessageItem("Loading recipes..."));
        const { data, error } = await supabase
            .from(RECIPE_TABLE)
            .select(RECIPE_COLUMNS)
            .eq("bool_active", true)
            .order("tmz_updated_at", { ascending: false, nullsFirst: false });

        if (error) {
            recipeList.replaceChildren(makeMessageItem("Recipes could not be loaded."));
            recipeCard.replaceChildren(makeParagraph(`Could not load recipes: ${error.message}`, "recipe-empty"));
            return;
        }

        recipes = data;
        if (recipes.length === 0) {
            selectedRecipeId = null;
            recipeList.replaceChildren(makeMessageItem("No recipes yet."));
            recipeCard.replaceChildren(makeParagraph("No recipes have been added yet.", "recipe-empty"));
            return;
        }

        if (!recipes.some((recipe) => recipe.uid_primary_key === selectedRecipeId)) {
            selectedRecipeId = recipes[0].uid_primary_key;
        }

        renderRecipeList();
        renderSelectedRecipe();
    }

    function renderRecipeList() {
        recipeList.replaceChildren();
        recipes.forEach((recipe) => {
            const item = document.createElement("li");
            const button = document.createElement("button");
            const title = document.createElement("span");
            const chef = document.createElement("span");

            button.type = "button";
            button.className = "recipe-list-button";
            button.setAttribute("aria-pressed", String(recipe.uid_primary_key === selectedRecipeId));
            title.textContent = recipe.txt_title;
            chef.className = "recipe-list-note";
            chef.textContent = recipe.txt_chef ? `Chef: ${recipe.txt_chef}` : "Unknown";
            button.append(title, chef);
            button.addEventListener("click", () => {
                selectedRecipeId = recipe.uid_primary_key;
                renderRecipeList();
                renderSelectedRecipe();
            });
            item.append(button);
            recipeList.append(item);
        });
    }

    function renderSelectedRecipe() {
        const recipe = recipes.find((item) => item.uid_primary_key === selectedRecipeId);
        if (!recipe) {
            recipeCard.replaceChildren(makeParagraph("Select a recipe to view it.", "recipe-empty"));
            return;
        }

        const header = document.createElement("header");
        header.className = "recipe-header";
        const titleContainer = document.createElement("div");
        titleContainer.className = "recipe-title";
        if (currentUser) {
            const editLink = document.createElement("button");
            editLink.type = "button";
            editLink.className = "recipe-edit-link";
            editLink.textContent = "Edit";
            editLink.setAttribute("aria-label", `Edit ${recipe.txt_title}`);
            editLink.addEventListener("click", () => startEditRecipe(recipe));
            titleContainer.append(editLink);
        }
        titleContainer.append(makeHeading(2, recipe.txt_title));
        if (recipe.txt_description) {
            titleContainer.append(makeParagraph(recipe.txt_description, "recipe-description"));
        }

        const meta = document.createElement("dl");
        meta.className = "recipe-meta";
        if (recipe.txt_servings) {
            meta.append(makeMetaField("Servings:", recipe.txt_servings));
        }
        meta.append(
            makeMetaField("Chef:", recipe.txt_chef || "Unknown"),
            makeMetaField("Last Updated:", formatDate(recipe.tmz_updated_at)),
        );
        titleContainer.append(meta);

        const photo = document.createElement("figure");
        photo.className = "recipe-photo";
        if (recipe.txt_photo_path) {
            const image = document.createElement("img");
            image.src = supabase.storage.from(PHOTO_BUCKET).getPublicUrl(recipe.txt_photo_path).data.publicUrl;
            image.alt = `Photo of ${recipe.txt_title}`;
            photo.append(image);
        } else {
            photo.setAttribute("role", "img");
            photo.setAttribute("aria-label", `No photo added for ${recipe.txt_title}`);
            photo.append(makeParagraph("No photo added", ""));
        }
        header.append(titleContainer, photo);

        const details = document.createElement("div");
        details.className = "recipe-details";
        details.append(
            makeRecipeSection("Ingredients", recipe.jsb_ingredients, "ul", "ingredients-list"),
            makeRecipeSection("Directions", recipe.jsb_directions, "ol"),
        );

        const directions = details.lastElementChild;
        if(recipe.servings) {
            directions.append(makeHeading(4, "Notes:", "recipe-notes-title"));
            directions.append(makeList(recipe.jsb_notes, "ul", "recipe-notes", "No notes added."));
        }
        recipeCard.replaceChildren(header, details);
    }

    async function saveRecipe(event) {
        event.preventDefault();
        if (!currentUser) {
            formStatus.textContent = "Sign in with an invited account before saving.";
            return;
        }

        formStatus.textContent = "Saving recipe...";
        const ingredients = readSubsections(formFields.ingredients);
        const directions = readSubsections(formFields.directions);
        if (!ingredients.some(({ items }) => items.length > 0)) {
            formStatus.textContent = "Add at least one ingredient before saving.";
            formFields.ingredients.querySelector("textarea").focus();
            return;
        }
        if (!directions.some(({ items }) => items.length > 0)) {
            formStatus.textContent = "Add at least one direction before saving.";
            formFields.directions.querySelector("textarea").focus();
            return;
        }

        const selectedFile = formFields.photo.files[0];
        let photoPath = recipes.find((recipe) => recipe.uid_primary_key === formFields.id.value)?.txt_photo_path ?? null;

        try {
            if (selectedFile) {
                if (!ALLOWED_PHOTO_TYPES.has(selectedFile.type)) {
                    throw new Error("Choose a JPG, PNG, or WebP image.");
                }
                if (selectedFile.size > MAX_PHOTO_SIZE) {
                    throw new Error("The photo must be 5 MB or smaller.");
                }
                photoPath = await uploadPhoto(selectedFile);
            }

            const recipeData = {
                txt_title: formFields.title.value.trim(),
                txt_description: formFields.description.value.trim(),
                txt_chef: formFields.chef.value.trim(),
                txt_servings: formFields.servings.value.trim() || null,
                jsb_ingredients: serializeSubsections(ingredients),
                jsb_directions: serializeSubsections(directions),
                jsb_notes: splitLines(formFields.notes.value),
                txt_photo_path: photoPath,
            };
            const recipeId = formFields.id.value;
            const query = recipeId
                ? supabase.from(RECIPE_TABLE).update(recipeData).eq("uid_primary_key", recipeId).select("uid_primary_key").single()
                : supabase.from(RECIPE_TABLE).insert({
                    ...recipeData,
                    uid_created_by: currentUser.id,
                    tmz_created_at: new Date().toISOString(),
                    bool_active: true,
                }).select("uid_primary_key").single();
            const { data, error } = await query;

            if (error) {
                throw error;
            }

            selectedRecipeId = data.uid_primary_key;
            formStatus.textContent = "Recipe saved.";
            statusMessage.textContent = "Recipe saved.";
            recipeEditor.close();
            recipeForm.reset();
            formFields.id.value = "";
            await loadRecipes();
        } catch (error) {
            formStatus.textContent = `Could not save recipe: ${error.message}`;
        }
    }

    async function uploadPhoto(file) {
        const extension = file.name.split(".").pop().toLowerCase();
        const path = `recipes/${crypto.randomUUID()}.${extension}`;
        const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(path, file, {
            contentType: file.type,
            upsert: false,
        });

        if (error) {
            throw error;
        }
        return path;
    }

    function startNewRecipe() {
        recipeForm.reset();
        formFields.id.value = "";
        resetSubsectionForms();
        formStatus.textContent = "";
        document.querySelector("#editor-title").textContent = "Add a recipe";
        recipeEditor.showModal();
        formFields.title.focus();
    }

    function startEditRecipe(recipe) {
        fillForm(recipe);
        formStatus.textContent = "";
        recipeEditor.showModal();
        formFields.title.focus();
    }

    function closeRecipeEditor() {
        recipeEditor.close();
        resetRecipeForm();
    }

    function resetRecipeForm() {
        recipeForm.reset();
        formFields.id.value = "";
        resetSubsectionForms();
        formStatus.textContent = "";
    }

    function fillForm(recipe) {
        formFields.id.value = recipe.uid_primary_key;
        formFields.title.value = recipe.txt_title;
        formFields.description.value = recipe.txt_description ?? "";
        formFields.chef.value = recipe.txt_chef ?? "";
        formFields.servings.value = recipe.txt_servings ?? "";
        renderSubsections(formFields.ingredients, "Ingredients", parseSubsections(recipe.jsb_ingredients));
        renderSubsections(formFields.directions, "Directions", parseSubsections(recipe.jsb_directions));
        formFields.notes.value = joinLines(recipe.jsb_notes);
        formFields.photo.value = "";
        document.querySelector("#editor-title").textContent = "Edit Recipe";
    }

    function resetSubsectionForms() {
        renderSubsections(formFields.ingredients, "Ingredients", [{ title: "", items: [] }]);
        renderSubsections(formFields.directions, "Directions", [{ title: "", items: [] }]);
    }

    function renderSubsections(container, sectionName, subsections) {
        container.replaceChildren();
        const entries = subsections.length > 0 ? subsections : [{ title: "", items: [] }];
        entries.forEach((subsection) => addSubsection(container, sectionName, subsection));
        updateSubsectionControls(container);
    }

    function addSubsection(container, sectionName, subsection = { title: "", items: [] }) {
        const entry = document.createElement("div");
        entry.className = "recipe-subsection-entry";
        const heading = document.createElement("h4");
        const titleLabel = document.createElement("label");
        const titleInput = document.createElement("input");
        const itemsLabel = document.createElement("label");
        const itemsTextarea = document.createElement("textarea");
        const removeButton = document.createElement("button");

        titleInput.type = "text";
        titleInput.className = "recipe-subsection-title";
        titleInput.value = subsection.title;
        titleLabel.append(document.createTextNode("Subsection title (optional)"), titleInput);

        itemsTextarea.rows = 5;
        itemsTextarea.className = "recipe-subsection-items";
        itemsTextarea.value = subsection.items.join("\n");
        itemsLabel.append(document.createTextNode(`${sectionName} (one item per line)`), itemsTextarea);

        removeButton.type = "button";
        removeButton.className = "button-secondary recipe-subsection-remove";
        removeButton.textContent = "Remove subsection";
        removeButton.addEventListener("click", () => {
            entry.remove();
            updateSubsectionControls(container);
        });

        entry.append(heading, titleLabel, itemsLabel, removeButton);
        container.append(entry);
        updateSubsectionControls(container, sectionName);
    }

    function updateSubsectionControls(container, sectionName = container.dataset.sectionName) {
        if (sectionName) {
            container.dataset.sectionName = sectionName;
        }
        const entries = [...container.querySelectorAll(".recipe-subsection-entry")];
        entries.forEach((entry, index) => {
            entry.querySelector("h4").textContent = `${container.dataset.sectionName} subsection ${index + 1}`;
            entry.querySelector("textarea").setAttribute(
                "aria-label",
                `${container.dataset.sectionName} subsection ${index + 1} items`,
            );
            entry.querySelector(".recipe-subsection-remove").hidden = entries.length === 1;
        });
    }

    function readSubsections(container) {
        return [...container.querySelectorAll(".recipe-subsection-entry")].map((entry) => ({
            title: entry.querySelector(".recipe-subsection-title").value.trim(),
            items: splitLines(entry.querySelector(".recipe-subsection-items").value),
        }));
    }
}

function makeRecipeSection(title, items, listType, listClass = "") {
    const section = document.createElement("section");
    section.className = "recipe-section";
    section.append(makeHeading(3, title));
    parseSubsections(items).forEach((subsection) => {
        if (subsection.title) {
            section.append(makeHeading(4, subsection.title, "recipe-subsection-heading"));
        }
        section.append(makeList(subsection.items, listType, listClass, "No items added."));
    });
    return section;
}

function makeList(items, listType, listClass, emptyText) {
    const list = document.createElement(listType);
    if (listClass) {
        list.className = listClass;
    }
    const values = Array.isArray(items) ? items : [];
    if (values.length === 0) {
        const item = document.createElement("li");
        item.className = "recipe-empty";
        item.textContent = emptyText;
        list.append(item);
        return list;
    }
    values.forEach((value) => {
        const item = document.createElement("li");
        item.textContent = value;
        list.append(item);
    });
    return list;
}

function makeMetaField(label, value) {
    const wrapper = document.createElement("div");
    wrapper.className = "recipe-meta-item";
    const term = document.createElement("dt");
    const description = document.createElement("dd");
    term.textContent = label;
    description.textContent = value;
    wrapper.append(term, description);
    return wrapper;
}

function makeHeading(level, text, className = "") {
    const heading = document.createElement(`h${level}`);
    heading.textContent = text;
    if (className) {
        heading.className = className;
    }
    return heading;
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
    item.className = "recipe-list-empty";
    item.textContent = text;
    return item;
}

function splitLines(value) {
    return value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

function serializeSubsections(subsections) {
    return subsections.flatMap(({ title, items }) => [
        ...(title ? [`${RECIPE_SUBSECTION_MARKER}${encodeURIComponent(title)}`] : []),
        ...items,
    ]);
}

function parseSubsections(value) {
    const subsections = [{ title: "", items: [] }];
    if (!Array.isArray(value)) {
        return subsections;
    }

    value.forEach((item) => {
        const text = String(item);
        if (text.startsWith(RECIPE_SUBSECTION_MARKER)) {
            try {
                const title = decodeURIComponent(text.slice(RECIPE_SUBSECTION_MARKER.length));
                if (title) {
                    subsections.push({ title, items: [] });
                    return;
                }
            } catch {
                // Preserve malformed marker-like legacy values as ordinary list items.
            }
        }
        subsections[subsections.length - 1].items.push(text);
    });

    const parsedSubsections = subsections.filter((subsection, index) => {
        return index > 0 ? subsection.title || subsection.items.length > 0 : subsection.items.length > 0;
    });
    return parsedSubsections.length > 0 ? parsedSubsections : [{ title: "", items: [] }];
}

function joinLines(value) {
    return Array.isArray(value) ? value.join("\n") : "";
}

function formatDate(value) {
    if (!value) {
        return "Not available";
    }
    return new Intl.DateTimeFormat(undefined, { dateStyle: "long" }).format(new Date(value));
}
