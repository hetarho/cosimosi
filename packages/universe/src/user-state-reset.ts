import { useAwakenRegistryStore } from './awaken-registry.ts'
import { useAdvanceAnnouncementStore } from './advance-announcement-store.ts'
import { resetAdvanceSkyRate, useAdvanceSweepStore } from './advance-sweep-store.ts'
import { useDeletionTargetStore } from './deletion-target-store.ts'
import { useDeletionDraftStore } from './deletion-draft-store.ts'
import { useDiaryDraftStore } from './diary-draft-store.ts'
import { useDiaryStore } from './diary-store.ts'
import { useDiaryMemoryNavigationStore } from './diary-memory-navigation-store.ts'
import { useEpisodicMemoryStore } from './episodic-memory-store.ts'
import { useLatentConsumedStore } from './latent-consumed-store.ts'
import { useInnerSkyTargetStore } from './inner-sky-target-store.ts'
import { useLaunchedNeuronsStore } from './launched-neurons-store.ts'
import { useNeuronStore } from './neuron-store.ts'
import { useOpenDiaryTargetStore } from './open-diary-target-store.ts'
import { useOpenedDiaryBodyStore } from './opened-diary-body-store.ts'
import { usePendingFlyTargetStore } from './pending-fly-target-store.ts'
import { useProposalStore } from './proposal-store.ts'
import { useRecallTargetStore } from './recall-target-store.ts'
import { useRecallDraftStore } from './recall-draft-store.ts'
import { useReleasedGroupsStore } from './released-groups-store.ts'
import { useSpotlightStore } from './spotlight-store.ts'
import { useSynapseStore } from './synapse-store.ts'
import { cancelPendingTimeSyncConsent } from './time-sync-consent-store.ts'
import { useUniverseClockStore } from './universe-clock-store.ts'

/**
 * Clears account-owned mirrors, drafts, and cross-route channels while the auth scope boundary
 * withholds consumers. Keep new account-scoped state registered here so account changes cannot carry
 * one person's data into another person's subtree. Device preferences are excluded deliberately;
 * `useUniverseViewStore` documents the view-mode choice it preserves across account switches.
 * It only clears: `resetUserState` advances the scope generation before any leg, which is what lets
 * the demo sandbox call this without fencing a signed-in visitor's in-flight completions.
 */
export function resetUniverseUserState(): void {
  useEpisodicMemoryStore.getState().clear()
  useNeuronStore.getState().clear()
  useSynapseStore.getState().clear()
  useUniverseClockStore.getState().clear()
  useDiaryStore.getState().clear()
  useDiaryMemoryNavigationStore.getState().clear()
  useReleasedGroupsStore.getState().reset()
  useRecallTargetStore.getState().clear()
  useOpenDiaryTargetStore.getState().clear()
  useOpenedDiaryBodyStore.getState().clear()
  useInnerSkyTargetStore.getState().clear()
  usePendingFlyTargetStore.getState().clear()
  useSpotlightStore.getState().clear()
  useDeletionTargetStore.getState().clear()
  useLatentConsumedStore.getState().reset()
  useAwakenRegistryStore.getState().reset()
  useAdvanceAnnouncementStore.getState().reset()
  useAdvanceSweepStore.getState().reset()
  resetAdvanceSkyRate()
  useLaunchedNeuronsStore.getState().reset()
  useDiaryDraftStore.getState().clear()
  useProposalStore.getState().reset()
  useRecallDraftStore.getState().reset()
  useDeletionDraftStore.getState().reset()
  cancelPendingTimeSyncConsent()
}
