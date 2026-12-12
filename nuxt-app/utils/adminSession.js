// Older logins used the same token and user keys in localStorage.
const stores = ['sessionStorage', 'localStorage']

function storageFor(name) {
  try {
    return window[name]
  } catch {
    // Some browsers block access to storage entirely.
    return null
  }
}

export function adminProfile(user) {
  if (!user || typeof user !== 'object') return null
  const strings = values => Array.isArray(values)
    ? values.filter(value => typeof value === 'string')
    : []

  // Login returns the account model. Never persist arbitrary response fields.
  return {
    id: user.id,
    User_Id: user.User_Id,
    name: user.name,
    User_Name: user.User_Name,
    email: user.email,
    Email: user.Email,
    roles: strings(user.roles),
    permissions: strings(user.permissions),
  }
}

export function readAdminSession() {
  for (const name of stores) {
    const storage = storageFor(name)
    try {
      const token = storage?.getItem('token')
      if (!token) continue

      // A damaged cache can still be recovered by validating the token at /api/user.
      let user = null
      try {
        user = adminProfile(JSON.parse(storage.getItem('user') || 'null'))
      } catch {
        storage.removeItem('user')
      }
      return { token, user }
    } catch {
      // Continue if only one storage area is available.
    }
  }
  return null
}

function clearStorage(storage) {
  try {
    storage?.removeItem('token')
    storage?.removeItem('user')
  } catch {
    // A blocked storage area must not prevent clearing the other one.
  }
}

export function clearAdminSession() {
  for (const name of stores) clearStorage(storageFor(name))
}

export function saveAdminSession(token, user, remember = false) {
  clearAdminSession()
  const storage = storageFor(remember ? 'localStorage' : 'sessionStorage')
  try {
    storage?.setItem('user', JSON.stringify(adminProfile(user)))
    storage?.setItem('token', token)
  } catch {
    // Avoid half-written sessions and keep the current login in memory only.
    clearStorage(storage)
  }
}

export function refreshAdminProfile(token, user) {
  for (const name of stores) {
    const storage = storageFor(name)
    try {
      if (storage?.getItem('token') === token) {
        storage.setItem('user', JSON.stringify(adminProfile(user)))
        return
      }
    } catch {
      // The profile is still available in memory.
    }
  }
}
