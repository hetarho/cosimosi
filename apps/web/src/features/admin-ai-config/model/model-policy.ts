import { AICapability, type ProviderKey } from '@cosimosi/api-client'

// How each capability's model listing binds a save. The policy is not on the wire: the server's
// registry declares one per capability (AI-40) and this map mirrors it — LLM is curated (ADMIN-19),
// embedding advisory (ADMIN-12). Nothing here names a provider or a model.
export type ModelPolicy = 'curated' | 'advisory'

export function modelPolicyFor(capability: AICapability): ModelPolicy {
  return capability === AICapability.AI_CAPABILITY_LLM ? 'curated' : 'advisory'
}

/** The providers that support and implement the capability, keyed or not. */
export function capableProviders(
  capability: AICapability,
  providers: ProviderKey[],
): ProviderKey[] {
  return providers.filter((provider) =>
    capability === AICapability.AI_CAPABILITY_LLM
      ? provider.supportsLlm && provider.implementedLlm
      : provider.supportsEmbedding && provider.implementedEmbedding,
  )
}

/**
 * The capability's fixed provider: the one capable provider when there is exactly one. Under the
 * curated policy it is shown as text, not offered as a choice (ADMIN-19).
 */
export function fixedProvider(
  capability: AICapability,
  providers: ProviderKey[],
): ProviderKey | undefined {
  const capable = capableProviders(capability, providers)
  return capable.length === 1 ? capable[0] : undefined
}
