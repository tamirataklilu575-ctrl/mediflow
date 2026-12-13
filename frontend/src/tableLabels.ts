// Copies each column title onto its cells, so the phone layout can show it
export function labelTables(root: HTMLElement) {
  root.querySelectorAll('table').forEach((table) => {
    const heads = Array.from(table.querySelectorAll('thead th')).map(
      (th) => th.textContent?.trim() ?? '',
    )
    table.querySelectorAll('tbody tr').forEach((row) => {
      Array.from(row.children).forEach((cell, i) => {
        if ((cell as HTMLTableCellElement).colSpan > 1) return
        const label = heads[i]
        if (label && cell.getAttribute('data-label') !== label) {
          cell.setAttribute('data-label', label)
        }
      })
    })
  })
}