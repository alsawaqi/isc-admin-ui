import type { AdminNavItem, AdminNavSection } from './adminNavigation'

type PageResult = { label: string; to: string; group: string }

export function searchAdminPages(sections: AdminNavSection[], query: string): PageResult[] {
  const words = query.trim().toLowerCase().split(/\s+/)
  const matches: PageResult[] = []

  // Only traverse the same permission-filtered tree that is visible in the sidebar.
  function visit(items: AdminNavItem[], group: string) {
    for (const item of items) {
      const path = group + ' › ' + item.label
      const text = path.toLowerCase()
      if (item.to && words.every(word => text.includes(word))) {
        matches.push({ label: item.label, to: item.to, group })
      }
      if (item.children) visit(item.children, path)
    }
  }

  for (const section of sections) visit(section.items, section.label)
  return matches
}
