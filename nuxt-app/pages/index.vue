<script setup lang="ts">
import { definePageMeta, useHead, useNuxtApp } from '#imports'
import { onBeforeUnmount, ref } from 'vue'
import { isAxiosError } from 'axios'
import { useAuth } from '~/stores/auth'
import { useFlashStore } from '~/stores/flashs'
import { getAdminLandingPath } from '~/utils/adminAccess'

definePageMeta({ layout: 'login' })
useHead({ title: 'Sign in · ISC Admin' })

const auth = useAuth()
const flash = useFlashStore()
const { $axios } = useNuxtApp()
const email = ref('')
const password = ref('')
const remember = ref(false)
const showPassword = ref(false)
const showHelp = ref(false)
const loading = ref(false)
const error = ref('')

let disposed = false
onBeforeUnmount(() => { disposed = true })

async function login() {
  if (loading.value) return
  loading.value = true
  error.value = ''
  showPassword.value = false
  let issuedToken: string | undefined
  try {
    const { data } = await $axios.post('/api/login', {
      email: email.value.trim(),
      password: password.value,
    })
    if (disposed) return
    if (!data?.user || typeof data.token !== 'string' || !data.token) throw new Error('Incomplete login')
    issuedToken = data.token
    auth.setAuth(data.user, data.token, remember.value)
    if (!auth.permissions.length) await auth.fetchUser()

    if (disposed || auth.token !== issuedToken) return
    password.value = ''
    flash.showWelcome(data.user.User_Name, getAdminLandingPath(auth.permissions), 900)
  } catch (cause) {
    if (issuedToken && auth.token === issuedToken) auth.logout()
    loading.value = false
    const status = isAxiosError(cause) ? cause.response?.status : undefined
    if (status === 401 || status === 422) {
      error.value = 'Check your email address and password and try again.'
    } else if (status === 403) {
      error.value = 'Access is blocked. Contact your administrator.'
    } else if (status === 429) {
      error.value = 'Too many sign-in attempts. Please wait before trying again.'
    } else {
      error.value = 'We couldn’t sign you in. Check your connection and try again.'
    }
  }
}
</script>

<template>
  <main class="sign-in">
    <section aria-labelledby="sign-in-title">
      <img src="/logo.jpg" alt="ISC" width="106" height="52">
      <h1 id="sign-in-title">Admin sign in</h1>
      <form @submit.prevent="login">
        <div v-if="error" role="alert" class="alert alert-danger mb-0">{{ error }}</div>
        <div>
          <label for="admin-email">Email address</label>
          <input id="admin-email" v-model="email" type="email" name="email" autocomplete="username"
            class="form-control" required :disabled="loading">
        </div>
        <div>
          <label for="your-password">Password</label>
          <div class="password-field">
            <input id="your-password" v-model="password" :type="showPassword ? 'text' : 'password'"
              name="password" autocomplete="current-password" class="form-control" required :disabled="loading">
            <button type="button" :aria-label="showPassword ? 'Hide password' : 'Show password'"
              aria-controls="your-password" @click="showPassword = !showPassword">
              <i aria-hidden="true" :class="showPassword ? 'ri-eye-off-line' : 'ri-eye-line'" />
            </button>
          </div>
        </div>
        <div class="options">
          <label><input v-model="remember" type="checkbox" :disabled="loading"> Remember me</label>
          <button type="button" aria-controls="access-help" :aria-expanded="showHelp"
            @click="showHelp = !showHelp">Forgot password?</button>
        </div>
        <p v-show="showHelp" id="access-help">
          Ask your system administrator to reset your password for your registered email address.
          Never share your password.
        </p>
        <button type="submit" class="btn btn-primary" :disabled="loading || !email.trim() || !password">
          {{ loading ? 'Signing in…' : 'Sign in' }}
        </button>
      </form>
    </section>
  </main>
</template>

<style scoped>
.sign-in {
  min-height: 100vh;
  min-height: 100dvh;
  display: grid;
  place-items: center;
  background: #0b2545;
  background-image: linear-gradient(90deg, #06192e90, transparent 80%), url('/industrial-motor.webp?v=deebfa8');
  background-position: 65% center;
  background-size: cover;
  padding: 18px;
  color: #16263b;
}
section {
  width: min(100%, 444px);
  min-width: 0;
  background: white;
  padding: clamp(22px, 5vw, 42px);
  border: 1px solid #dce4ed;
  box-shadow: 0 12px 36px #183e6410;
  border-radius: 4px;
  border-top: 5px solid #2059bf;
}
@media (min-width: 860px) {
  .sign-in { justify-items: start; padding-inline-start: clamp(60px, 10vw, 280px); }
}
#sign-in-title { margin: 24px 0; font-family: var(--isc-face); text-transform: uppercase; font-size: 32px !important; line-height: 1.25; color: inherit; }
form { display: grid; gap: 18px; }
label, button { font-size: 14px; font-weight: 500; }
.form-control {
  border-radius: 3px;
  margin-top: 6px;
  min-height: 48px;
  font-size: 16px;
  color: inherit;
  background: white;
  border-color: #bcc9d7;
}
.password-field { position: relative; }
.password-field input { padding-inline-end: 48px; }
.password-field button { position: absolute; inset: 0 0 0 auto; width: 48px; font-size: 21px; color: #485c72; }
.options { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0 12px; }
.options label, .options button { display: flex; align-items: center; gap: 8px; min-height: 44px; cursor: pointer; }
.options button { color: #184ead; }
.options input { accent-color: #2052b9; width: 17px; height: 17px; }
p { background: #eef5ff; color: #264569; font-size: 14px; padding: 12px; border-radius: 8px; margin: 0; }
.btn { border-radius: 3px; background: #1d55bd; border-color: #1d55bd; min-height: 48px; font-size: 16px; }
.btn:hover { background: #174594; }
:focus-visible { outline: 3px solid #4b83df; outline-offset: 2px; }
</style>
