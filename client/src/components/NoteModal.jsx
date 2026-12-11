import { useEffect, useState } from 'react';
import { renderSafeMarkdown } from '../utils/markdown.js';

// Classic stationery card colours
const COLOUR_OPTIONS = [
  { label: 'Ivory', value: '#ffffff' },
  { label: 'Canary', value: '#fff9e6' },
  { label: 'Sage', value: '#eff6ee' },
  { label: 'Ice', value: '#eef4fa' },
  { label: 'Lilac', value: '#f5f0fa' },
  { label: 'Rose', value: '#fdf0f0' },
];

// NoteModal is a pop-up form used for both creating and editing a note.
export default function NoteModal({ initialNote, onSave, onClose }) {
  const isEditing = Boolean(initialNote);

  const [title, setTitle] = useState(initialNote ? initialNote.title : '');
  const [content, setContent] = useState(initialNote ? initialNote.content : '');
  const [tagsText, setTagsText] = useState(
    initialNote && initialNote.tags ? initialNote.tags.join(', ') : ''
  );
  const [colour, setColour] = useState(
    initialNote && initialNote.colour ? initialNote.colour : '#ffffff'
  );
  const [pinned, setPinned] = useState(
    initialNote ? Boolean(initialNote.pinned) : false
  );
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [contentMode, setContentMode] = useState('edit'); // 'edit' | 'preview'

  // Close modal when pressing Escape
  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError('');

    if (!title.trim()) {
      setFormError('Please enter a title for your note.');
      return;
    }

    // Turn comma-separated text like "work, ideas" into ["work", "ideas"]
    const tags = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter((t) => t.length > 0);

    setSaving(true);
    try {
      await onSave({
        title: title.trim(),
        content,
        tags,
        colour,
        pinned,
      });
    } catch (err) {
      setFormError(err.message || 'Could not save note.');
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      {/* stopPropagation prevents clicks inside the modal from closing it */}
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="serif-title">{isEditing ? 'Edit Note' : 'New Note'}</h2>
          <button type="button" className="close-btn" onClick={onClose} title="Close (Esc)">
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form">
          {formError && <div className="form-error">{formError}</div>}

          <label className="field-label">
            Title *
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Give your note a title..."
              autoFocus
            />
          </label>

          <div className="field-label">
            <div className="content-header">
              <span>Content</span>
              <div className="editor-tabs">
                <button
                  type="button"
                  className={`tab-btn ${contentMode === 'edit' ? 'active' : ''}`}
                  onClick={() => setContentMode('edit')}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className={`tab-btn ${contentMode === 'preview' ? 'active' : ''}`}
                  onClick={() => setContentMode('preview')}
                >
                  Preview
                </button>
              </div>
            </div>

            {contentMode === 'edit' ? (
              <textarea
                rows={6}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write your note here... (Markdown supported: # Heading, - list, **bold**)"
              />
            ) : (
              <div className="markdown-preview markdown-body">
                {content.trim() ? (
                  <div
                    dangerouslySetInnerHTML={{
                      __html: renderSafeMarkdown(content),
                    }}
                  />
                ) : (
                  <p className="preview-empty">Nothing to preview yet.</p>
                )}
              </div>
            )}
          </div>

          <label className="field-label">
            Tags (comma-separated)
            <input
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="e.g. work, ideas, shopping"
            />
          </label>

          <div className="field-label">
            <span>Card Colour</span>
            <div className="colour-picker">
              {COLOUR_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  title={option.label}
                  className={`colour-swatch ${colour === option.value ? 'selected' : ''}`}
                  style={{ backgroundColor: option.value }}
                  onClick={() => setColour(option.value)}
                />
              ))}
            </div>
          </div>

          <label className="pin-checkbox">
            <input
              type="checkbox"
              checked={pinned}
              onChange={(e) => setPinned(e.target.checked)}
            />
            Pin this note to the top
          </label>

          <div className="modal-footer">
            <button type="button" className="secondary-btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="primary-btn" disabled={saving}>
              {saving ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Note'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
