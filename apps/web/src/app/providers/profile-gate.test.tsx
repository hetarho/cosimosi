// @vitest-environment jsdom

import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { Code, ConnectError, createRouterTransport } from '@connectrpc/connect'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AccountService, ErrorInfoSchema } from '@cosimosi/api-client'
import { createAuthFacade } from '@cosimosi/auth'
import { pendingInvite } from '@cosimosi/account'
import { FakeAuthAdapter } from '@cosimosi/auth/testing'
import { createClientCacheQueryClient } from '@cosimosi/client-cache'
import { m } from '../../shared/i18n/index.ts'
import { createObservabilityFacade } from '@cosimosi/observability'
import { ObservabilityProvider } from '@cosimosi/observability/react'

import { WebAuthProvider } from './auth-provider.tsx'
import { DecorationBootstrap } from './decoration-bootstrap.tsx'
import { ProfileGate } from './profile-gate.tsx'
import { WebClientCacheProvider } from './query-provider.tsx'
import { WebToastProvider } from './toast-provider.tsx'

describe('ProfileGate', () => {
  const disposers: Array<() => void | Promise<void>> = []

  afterEach(async () => {
    while (disposers.length) await disposers.pop()?.()
  })

  it('releases the palette gate and routed child only for a present profile', async () => {
    const harness = await renderGate('present')

    await vi.waitFor(() => expect(harness.container.textContent).toContain('product-child'))
    expect(harness.paletteReads()).toBe(1)
  })

  it('renders the one-field nickname step and issues no palette/product read for absence', async () => {
    const harness = await renderGate('absent')

    await vi.waitFor(() =>
      expect(harness.container.textContent).toContain(m.signup_nickname_title()),
    )
    expect(harness.container.querySelectorAll('input')).toHaveLength(1)
    expect(harness.container.textContent).not.toContain('product-child')
    expect(harness.paletteReads()).toBe(0)

    pendingInvite.capture('held-token')
    const input = harness.container.querySelector('input')
    const form = harness.container.querySelector('form')
    const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    expect(input).not.toBeNull()
    expect(form).not.toBeNull()
    await act(async () => {
      valueSetter?.call(input, 'Nova')
      input?.dispatchEvent(new Event('input', { bubbles: true }))
    })
    const originalDateTimeFormat = Intl.DateTimeFormat
    Intl.DateTimeFormat = (() => {
      throw new Error('Intl unavailable')
    }) as unknown as typeof Intl.DateTimeFormat
    try {
      await act(async () => {
        form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
      })
      await vi.waitFor(() => expect(harness.signupRequests).toHaveLength(1))
    } finally {
      Intl.DateTimeFormat = originalDateTimeFormat
    }
    expect(harness.signupRequests[0]).toEqual({
      nickname: 'Nova',
      timezone: 'UTC',
      locale: 'en',
      inviteToken: 'held-token',
    })
    await vi.waitFor(() =>
      expect(harness.container.textContent).toContain(m.signup_nickname_failed()),
    )
  })

  it('renders neutral retry and sign-out controls only for a genuine read refusal', async () => {
    const harness = await renderGate('refused')

    await vi.waitFor(() =>
      expect(harness.container.textContent).toContain(m.signup_profile_refused()),
    )
    expect(harness.container.textContent).toContain(m.signup_profile_retry())
    expect(harness.container.textContent).toContain(m.signup_profile_sign_out())
    expect(harness.container.textContent).not.toContain(m.signup_nickname_title())
    expect(harness.paletteReads()).toBe(0)
  })

  it('renders the restore screen for a withdrawn refusal and issues no palette read', async () => {
    const harness = await renderGate('withdrawn')

    await vi.waitFor(() =>
      expect(harness.container.textContent).toContain(m.restore_account_title()),
    )
    expect(harness.container.textContent).toContain(
      m.restore_account_deadline({ date: '2026-12-31' }),
    )
    expect(harness.container.textContent).toContain(m.restore_account_action())
    expect(harness.container.textContent).toContain(m.signup_profile_sign_out())
    expect(harness.container.textContent).not.toContain(m.signup_profile_refused())
    expect(harness.container.textContent).not.toContain('product-child')
    expect(harness.paletteReads()).toBe(0)
  })

  it('restores once, keeps the screen busy until the re-read settles, then renders the children', async () => {
    const harness = await renderGate('withdrawn')
    await vi.waitFor(() =>
      expect(buttonByText(harness.container, m.restore_account_action())).not.toBeNull(),
    )

    harness.holdProfileRead()
    const readsBefore = harness.profileReads()
    await act(async () => {
      buttonByText(harness.container, m.restore_account_action())?.click()
    })
    await vi.waitFor(() => expect(harness.restoreCalls()).toBe(1))
    await vi.waitFor(() => expect(harness.profileReads()).toBe(readsBefore + 1))
    expect(harness.container.textContent).toContain(m.restore_account_title())
    expect(harness.container.textContent).not.toContain('product-child')
    // The mutation spans the re-read, so the button stays busy while the read is held.
    await vi.waitFor(() =>
      expect(harness.container.querySelector('button[aria-busy="true"]')?.textContent).toContain(
        m.restore_account_action(),
      ),
    )
    expect(harness.container.textContent).toContain(m.restore_account_title())

    await act(async () => harness.releaseProfileRead())
    await vi.waitFor(() => expect(harness.container.textContent).toContain('product-child'))
    expect(harness.container.textContent).not.toContain(m.restore_account_title())
    expect(harness.restoreCalls()).toBe(1)
  })

  it('leaves sign-out as the only control once the restore window has expired', async () => {
    const harness = await renderGate('withdrawn', { restore: 'expired' })
    await vi.waitFor(() =>
      expect(buttonByText(harness.container, m.restore_account_action())).not.toBeNull(),
    )

    await act(async () => {
      buttonByText(harness.container, m.restore_account_action())?.click()
    })
    await vi.waitFor(() =>
      expect(harness.container.textContent).toContain(m.restore_account_expired()),
    )
    expect(harness.container.querySelector('[role="alert"]')?.textContent).toBe(
      m.restore_account_expired(),
    )
    expect(buttonByText(harness.container, m.restore_account_action())).toBeNull()
    expect(harness.container.querySelectorAll('button')).toHaveLength(1)
    expect(harness.container.textContent).toContain(m.signup_profile_sign_out())
    expect(harness.profileReads()).toBe(1)
  })

  it('keeps the restore action after any other restore failure and shows the error toast', async () => {
    const harness = await renderGate('withdrawn', { restore: 'unavailable' })
    await vi.waitFor(() =>
      expect(buttonByText(harness.container, m.restore_account_action())).not.toBeNull(),
    )

    await act(async () => {
      buttonByText(harness.container, m.restore_account_action())?.click()
    })
    await vi.waitFor(() => expect(harness.restoreCalls()).toBe(1))
    await vi.waitFor(() =>
      expect(
        buttonByText(harness.container, m.restore_account_action())?.hasAttribute('disabled'),
      ).toBe(false),
    )
    expect(harness.container.textContent).toContain(m.restore_account_title())
    expect(harness.container.textContent).not.toContain(m.restore_account_expired())
    expect(
      document.body.querySelector(
        '[role="status"], [role="alert"], [data-radix-toast-announce-exclude]',
      ),
    ).not.toBeNull()
    expect(harness.profileReads()).toBe(1)
  })

  it('still renders the restore screen, without the date line, when the refusal carries no deadline', async () => {
    const harness = await renderGate('withdrawn', { deadline: '' })

    await vi.waitFor(() =>
      expect(harness.container.textContent).toContain(m.restore_account_title()),
    )
    expect(harness.container.textContent).toContain(m.restore_account_action())
    expect(harness.container.textContent).not.toContain(m.restore_account_deadline({ date: '' }))
    expect(harness.container.textContent).not.toContain('2026')
  })

  function buttonByText(container: HTMLElement, text: string) {
    return (
      Array.from(container.querySelectorAll('button')).find((b) => b.textContent === text) ?? null
    )
  }

  async function renderGate(
    profile: 'present' | 'absent' | 'refused' | 'withdrawn',
    options: { restore?: 'ok' | 'expired' | 'unavailable'; deadline?: string } = {},
  ) {
    const deadline = options.deadline ?? '2026-12-31T12:00:00Z'
    const restoreMode = options.restore ?? 'ok'
    let restored = false
    let profileReads = 0
    let restoreCalls = 0
    let hold: Promise<void> | null = null
    let release: () => void = () => {}
    const refusal = (code: Code, reason: string, metadata: Record<string, string> = {}) =>
      new ConnectError('refused', code, undefined, [
        { desc: ErrorInfoSchema, value: { reason, domain: 'platform', metadata } },
      ])
    const actEnvironment = globalThis as typeof globalThis & {
      IS_REACT_ACT_ENVIRONMENT?: boolean
    }
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = true
    let paletteReads = 0
    const signupRequests: Array<Record<string, unknown>> = []
    const transport = createRouterTransport(({ service }) => {
      service(AccountService, {
        async getProfile() {
          profileReads += 1
          if (hold) await hold
          if (profile === 'withdrawn' && !restored) {
            throw refusal(
              Code.PermissionDenied,
              'PLATFORM_ACCOUNT_WITHDRAWN',
              deadline ? { restore_deadline_at: deadline } : {},
            )
          }
          if (profile === 'refused') throw new Error('profile refused')
          if (profile === 'absent') return {}
          return {
            profile: {
              nickname: 'Test user',
              timezone: 'UTC',
              locale: 'en',
              email: 'test@example.test',
              createdAt: '2026-07-26T00:00:00Z',
            },
          }
        },
        restoreAccount() {
          restoreCalls += 1
          if (restoreMode === 'expired') {
            throw refusal(Code.FailedPrecondition, 'ACCOUNT_RESTORE_WINDOW_EXPIRED')
          }
          if (restoreMode === 'unavailable') throw refusal(Code.Unavailable, 'PLATFORM_UNAVAILABLE')
          restored = true
          return {}
        },
        getMoodColors() {
          paletteReads += 1
          return { colors: [] }
        },
        signUp(request) {
          signupRequests.push({
            nickname: request.nickname,
            timezone: request.timezone,
            locale: request.locale,
            inviteToken: request.inviteToken,
          })
          throw new Error('server refused')
        },
      })
    })
    const facade = createAuthFacade({
      adapter: new FakeAuthAdapter({
        initial: { userId: 'profile-user', expiresAt: Date.now() + 60_000 },
      }),
    })
    const observability = createObservabilityFacade()
    const queryClient = createClientCacheQueryClient()
    const container = document.createElement('div')
    const root = createRoot(container)
    await expect.poll(() => facade.snapshot.userId).toBe('profile-user')

    await act(async () => {
      root.render(
        <ObservabilityProvider facade={observability}>
          {/* The cache provider drops session-scoped toasts on a scope change, so the queue has to be
              above it here exactly as it is in App.tsx. */}
          <WebToastProvider>
            <WebAuthProvider facade={facade}>
              <WebClientCacheProvider queryClient={queryClient} transport={transport}>
                <ProfileGate>
                  <DecorationBootstrap>
                    <span>product-child</span>
                  </DecorationBootstrap>
                </ProfileGate>
              </WebClientCacheProvider>
            </WebAuthProvider>
          </WebToastProvider>
        </ObservabilityProvider>,
      )
    })

    disposers.push(async () => {
      await act(async () => root.unmount())
      pendingInvite.clear()
      queryClient.clear()
      observability.dispose()
      facade.dispose()
      actEnvironment.IS_REACT_ACT_ENVIRONMENT = false
    })
    return {
      container,
      paletteReads: () => paletteReads,
      signupRequests,
      profileReads: () => profileReads,
      restoreCalls: () => restoreCalls,
      holdProfileRead() {
        hold = new Promise<void>((resolve) => {
          release = resolve
        })
      },
      releaseProfileRead() {
        release()
        hold = null
      },
    }
  }
})
