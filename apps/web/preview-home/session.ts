import { createObservabilityFacade } from '@cosimosi/observability'
import { createTestHarnessFakes } from '../src/shared/testing/fakes.ts'
import { transport } from './transport.ts'

const { authFacade, queryClient } = createTestHarnessFakes({
  userId: 'one-universe-product-preview',
  expiresAt: Number.MAX_SAFE_INTEGER,
})
export const previewProps = {
  authFacade,
  queryClient,
  transport,
  observabilityFacade: createObservabilityFacade(),
  locale: 'ko' as const,
}
