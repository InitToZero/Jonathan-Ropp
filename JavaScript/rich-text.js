const TOOLBAR = [
    [{ header: [3, 4, false] }],
    ["bold", "italic", "underline", "strike"],
    [{ list: "ordered" }, { list: "bullet" }],
    [{ indent: "-1" }, { indent: "+1" }],
    ["link"],
    ["clean"],
];

export function createRichTextEditor(container, label) {
    const editor = new window.Quill(container, {
        theme: "snow",
        placeholder: `Enter ${label.toLowerCase()}...`,
        formats: ["header", "bold", "italic", "underline", "strike", "list", "indent", "link"],
        modules: { toolbar: TOOLBAR },
    });
    editor.root.setAttribute("aria-label", `${label} editor`);
    return editor;
}

export function createReadOnlyRichTextEditor(container, label) {
    const editor = new window.Quill(container, {
        readOnly: true,
        theme: "snow",
        formats: ["header", "bold", "italic", "underline", "strike", "list", "indent", "link"],
        modules: { toolbar: false },
    });
    editor.root.setAttribute("aria-label", label);
    return editor;
}

export function getRichTextDelta(editor) {
    return { ops: editor.getContents().ops };
}

export function getRichTextText(editor) {
    return editor.getText().trim();
}

export function hasRichTextContent(delta) {
    return delta.ops.some(({ insert }) => typeof insert === "string" && insert.trim().length > 0);
}

export function hasRichTextEmbeds(delta) {
    return delta.ops.some(({ insert }) => typeof insert !== "string");
}

export function toRichTextDelta(value, listType = null) {
    if (value && typeof value === "object" && !Array.isArray(value)) {
        if (Array.isArray(value.ops)) {
            return value;
        }
        throw new TypeError("Rich text content must be a Quill Delta document.");
    }

    if (typeof value === "string") {
        const text = value.replace(/\r\n?/g, "\n");
        return text.trim()
            ? { ops: [{ insert: text.endsWith("\n") ? text : `${text}\n` }] }
            : emptyRichTextDelta();
    }

    if (Array.isArray(value)) {
        const ops = [];
        value.forEach((item) => {
            const text = String(item);
            if (!text.trim()) {
                return;
            }
            ops.push({ insert: text });
            ops.push({
                insert: "\n",
                ...(listType ? { attributes: { list: listType } } : {}),
            });
        });
        return ops.length > 0 ? { ops } : emptyRichTextDelta();
    }

    return emptyRichTextDelta();
}

export function setReadOnlyRichText(editor, value, listType = null, emptyText = "") {
    const delta = toRichTextDelta(value, listType);
    if (!hasRichTextContent(delta) && emptyText) {
        editor.setContents({ ops: [{ insert: `${emptyText}\n` }] });
        editor.root.classList.add("rich-text-empty");
        return;
    }

    editor.setContents(delta);
    editor.root.classList.toggle("rich-text-empty", !hasRichTextContent(delta));
}

function emptyRichTextDelta() {
    return { ops: [{ insert: "\n" }] };
}
