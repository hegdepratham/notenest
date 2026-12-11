import { jsPDF } from 'jspdf';

// Turn a note title into a safe filename (e.g. "Buy Milk!" -> "buy-milk")
function toSafeFilename(title) {
  return (
    (title || 'note')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'note'
  );
}

// Export a single note as a downloadable .pdf file
export function exportNoteAsPdf(note) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const margin = 48;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const maxLineWidth = pageWidth - margin * 2;
  let y = 56;

  // Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  const titleLines = doc.splitTextToSize(note.title || 'Untitled Note', maxLineWidth);
  doc.text(titleLines, margin, y);
  y += titleLines.length * 22 + 6;

  // Metadata (date + tags + pinned)
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(100);
  const dateText = new Date(note.createdAt).toLocaleString();
  const tagsText =
    note.tags && note.tags.length > 0
      ? `Tags: ${note.tags.map((t) => `#${t}`).join(' ')}`
      : 'Tags: none';
  const metaLine = `${dateText}  |  ${tagsText}${note.pinned ? '  |  Pinned' : ''}`;
  const metaLines = doc.splitTextToSize(metaLine, maxLineWidth);
  doc.text(metaLines, margin, y);
  y += metaLines.length * 14 + 14;

  // Divider line
  doc.setDrawColor(210);
  doc.line(margin, y, pageWidth - margin, y);
  y += 22;

  // Note content (wraps long lines and adds pages if needed)
  doc.setTextColor(30);
  doc.setFontSize(12);
  const bodyText = note.content || '(Empty note)';
  const contentLines = doc.splitTextToSize(bodyText, maxLineWidth);

  for (const line of contentLines) {
    if (y > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
    doc.text(line, margin, y);
    y += 18;
  }

  doc.save(`${toSafeFilename(note.title)}.pdf`);
}

// Export all notes together into a single downloadable .md file
export function exportAllNotesAsMarkdown(notes) {
  const sections = notes.map((note) => {
    const dateText = new Date(note.createdAt).toLocaleString();
    const tagsLine =
      note.tags && note.tags.length > 0
        ? note.tags.map((t) => `#${t}`).join(' ')
        : 'none';

    return [
      `# ${note.title}`,
      '',
      `- **Created:** ${dateText}`,
      `- **Pinned:** ${note.pinned ? 'Yes' : 'No'}`,
      `- **Tags:** ${tagsLine}`,
      `- **Colour:** ${note.colour || '#ffffff'}`,
      '',
      note.content || '',
    ].join('\n');
  });

  const markdownFile = sections.join('\n\n---\n\n') + '\n';
  const blob = new Blob([markdownFile], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = 'notenest-notes.md';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
