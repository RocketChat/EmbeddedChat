async function saveTokenLocalStorage(token, key = 'ec_token') {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, token);
    }
  } catch {
    // Ignore storage access or quota errors
  }
}

async function getTokenLocalStorage(key = 'ec_token') {
  try {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(key);
    }
  } catch {
    return null;
  }
  return null;
}

async function deleteTokenLocalStorage(key = 'ec_token') {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage access errors
  }
}

async function saveTokenSecure(token) {
  return this.handleSecureLogin('save', token);
}

async function getTokenSecure() {
  const response = await this.handleSecureLogin('get');
  return response?.token !== undefined ? response.token : null;
}

async function deleteTokenSecure() {
  return this.handleSecureLogin('delete');
}

export function getTokenStorage(secure = false, key = 'ec_token') {
  if (secure) {
    return {
      saveToken: saveTokenSecure,
      getToken: getTokenSecure,
      deleteToken: deleteTokenSecure,
    };
  }
  return {
    saveToken: (token) => saveTokenLocalStorage(token, key),
    getToken: () => getTokenLocalStorage(key),
    deleteToken: () => deleteTokenLocalStorage(key),
  };
}
