import { renderSafeMarkdown } from '../utils/markdown.js';
import { exportNoteAsPdf } from '../utils/exportNotes.js';

// Map any dark-theme hexes back to classic light stationery tones
const DARK_TO_CLASSIC_MAP = {
  '#222d2a': '#ffffff',
  '#2f2720': '#fff9e6',
  '#2d2721': '#fff9e6',
  '#1e332a': '#eff6ee',
  '#1f2c38': '#eef4fa',
  '#2d2436': '#f5f0fa',
  '#362322': '#fdf0f0',
};

function getCardBackground(colour) {
  if (!colour) return '#ffffff';
  return DARK_TO_CLASSIC_MAP[colour.toLowerCase()] || colour;
}

// NoteCard displays a single note in the grid.
// Props:
// - note: the note object ({ id, title, content, tags, colour, pinned, createdAt })
// - selectedTag: currently active tag filter (or null)
// - onTagClick: function called when a tag chip is clicked
// - onEdit: function called when Edit is clicked
// - onDelete: function called when Delete is clicked
// - onTogglePin: function called when the Pin button is clicked
export default function NoteCard({
  note,
  selectedTag,
  onTagClick,
  onEdit,
  onDelete,
  onTogglePin,
}) {
  const formattedDate = new Date(note.createdAt).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <article
      className="note-card"
      style={{ backgroundColor: getCardBackground(note.colour) }}
    >
      <div className="note-card-header">
        <h3 className="note-title">{note.title}</h3>
        <button
          type="button"
          className={`pin-btn ${note.pinned ? 'is-pinned' : ''}`}
          onClick={() => onTogglePin(note)}
          title={note.pinned ? 'Unpin note' : 'Pin note to top'}
        >
          {note.pinned ? 'Pinned' : 'Pin'}
        </button>
      </div>

      {note.content && (
        <div
          className="note-content markdown-body"
          dangerouslySetInnerHTML={{ __html: renderSafeMarkdown(note.content) }}
        />
      )}

      {note.tags && note.tags.length > 0 && (
        <div className="note-tags">
          {note.tags.map((tag) => (
            <button
              key={tag}
              type="button"
              className={`tag-chip ${selectedTag === tag ? 'active' : ''}`}
              onClick={() => onTagClick(tag)}
            >
              #{tag}
            </button>
          ))}
        </div>
      )}

      <div className="note-card-footer">
        <span className="note-date">{formattedDate}</span>
        <div className="note-actions">
          <button
            type="button"
            className="action-btn"
            onClick={() => exportNoteAsPdf(note)}
            title="Export this note as a PDF"
          >
            PDF
          </button>
          <button
            type="button"
            className="action-btn"
            onClick={() => onEdit(note)}
          >
            Edit
          </button>
          <button
            type="button"
            className="action-btn delete-btn"
            onClick={() => onDelete(note.id)}
          >
            Delete
          </button>
        </div>
      </div>
    </article>
  );
}
