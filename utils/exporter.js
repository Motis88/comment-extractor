window.CommentExporter = (function() {
  'use strict';

  function formatForExport(comment) {
    return {
      'Comment ID': comment.commentId,
      'Author': comment.authorName,
      'Profile URL': comment.authorLink,
      'Text': comment.commentText,
      'Date': comment.timestamp,
      'Likes': comment.likes,
      'Parent ID': comment.parentId || '',
      'Depth': comment.depth
    };
  }

  function exportCSV(comments) {
    if (!comments || comments.length === 0) {
      alert('No comments to export');
      return;
    }

    const headers = ['Comment ID', 'Author', 'Profile URL', 'Text', 'Date', 'Likes', 'Parent ID', 'Depth'];
    const rows = comments.map(comment => {
      const formatted = formatForExport(comment);
      return headers.map(header => {
        const value = formatted[header];
        const stringValue = value !== null && value !== undefined ? String(value) : '';
        // Escape quotes and wrap in quotes if contains comma, quote, or newline
        if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n')) {
          return `"${stringValue.replace(/"/g, '""')}"`;
        }
        return stringValue;
      });
    });

    // Add BOM for UTF-8
    let csvContent = '\uFEFF';
    csvContent += headers.join(',') + '\n';
    csvContent += rows.map(row => row.join(',')).join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    
    link.setAttribute('href', url);
    link.setAttribute('download', `comments_${Date.now()}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  function exportXLSX(comments) {
    if (!comments || comments.length === 0) {
      alert('No comments to export');
      return;
    }

    if (typeof XLSX === 'undefined') {
      alert('XLSX library not loaded');
      return;
    }

    const data = comments.map(formatForExport);
    const worksheet = XLSX.utils.json_to_sheet(data);

    // Set column widths
    const colWidths = [
      { wch: 20 }, // Comment ID
      { wch: 20 }, // Author
      { wch: 40 }, // Profile URL
      { wch: 50 }, // Text
      { wch: 20 }, // Date
      { wch: 10 }, // Likes
      { wch: 20 }, // Parent ID
      { wch: 8 }   // Depth
    ];
    worksheet['!cols'] = colWidths;

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Comments');

    XLSX.writeFile(workbook, `comments_${Date.now()}.xlsx`);
  }

  return {
    exportCSV,
    exportXLSX
  };
})();
