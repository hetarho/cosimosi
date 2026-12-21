package memory

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"strconv"
	"strings"

	"github.com/cosimosi/api/internal/platform"
)

// Paid-action idempotency — the receipt layer that makes a paid action's client retry
// safe. A client mints one operation id per intent; a paid use-case looks up a matching receipt
// (under the per-user graph lock) before doing any work, so a response-loss retry — same id, same
// canonical input — replays the original committed response WITHOUT a second spend or a second
// recall, while a different input under the same id is refused. The receipt, the Twinkle debit,
// and the effects all land in ONE transaction, so a receipt exists iff its effects committed.

var (
	// ErrOperationIDRequired rejects a paid action with no client operation id — a contract
	// fault surfaced as invalid input.
	ErrOperationIDRequired = errors.New("paid action requires a client operation id")
	// ErrOperationConflict is the same-id/different-input refusal: the operation id already
	// committed a DIFFERENT canonical request, so replaying its receipt would return the wrong
	// result. The client must mint a fresh id.
	ErrOperationConflict = errors.New("paid action operation id was used for a different request")
	// ErrSyncConsentRequired is the pre-spend refusal when a recall/whole-diary recall would advance
	// the universe clock but the request did not consent. Raised before any spend or effect,
	// so nothing is charged; the client refreshes sync-status and shows the consent modal.
	ErrSyncConsentRequired = errors.New("recall requires explicit consent to advance the universe clock")
)

// PaidActionKind names which metered action a receipt records — it matches action_kind in
// memory_paid_action_receipts and the FE session's action label.
type PaidActionKind string

const (
	PaidActionRestoreMemoryText PaidActionKind = "restore_memory_text"
	PaidActionRecall            PaidActionKind = "recall"
	PaidActionDiaryRecall       PaidActionKind = "diary_recall"
	PaidActionViewSemantic      PaidActionKind = "view_semantic"
	PaidActionViewDiary         PaidActionKind = "view_diary"
)

// PaidActionReceipt is one committed paid action's idempotency record: the client
// operation id, the action kind + canonical request fingerprint a retry is matched against, the
// retained target it cascades with (exactly one of the two ids is set), and the original typed
// response encoded as domain JSON — proto never enters the domain (§2.4). Response is opaque to
// persistence; only the owning use-case encodes/decodes it.
type PaidActionReceipt struct {
	OperationID        string
	Kind               PaidActionKind
	RequestFingerprint string
	EpisodicMemoryID   *string
	DiaryID            *string
	Response           []byte
}

// PaidActionReceiptStore is the consumer-owned receipt port (§2.4), embedded in the paid-action
// transactions so the lookup and the commit-time write join the same transaction as the debit and
// effects. Get returns found=false for no prior commit; Insert writes the commit-time receipt
// (once, after the effects, under the graph lock). The concrete is memory/pg.
type PaidActionReceiptStore interface {
	GetPaidActionReceipt(ctx context.Context, scope platform.UserScope, operationID string) (PaidActionReceipt, bool, error)
	InsertPaidActionReceipt(ctx context.Context, scope platform.UserScope, receipt PaidActionReceipt) error
}

// replayReceipt resolves a matching receipt into its stored response, or a conflict. found=false
// means no prior commit (do the work). A found receipt of a different kind or fingerprint is
// ErrOperationConflict (A2 — same id, different input); an exact match hands back the stored
// response bytes to decode and return verbatim.
func replayReceipt(receipt PaidActionReceipt, found bool, kind PaidActionKind, fingerprint string) ([]byte, bool, error) {
	if !found {
		return nil, false, nil
	}
	if receipt.Kind != kind || receipt.RequestFingerprint != fingerprint {
		return nil, false, ErrOperationConflict
	}
	return receipt.Response, true, nil
}

// recallFingerprint / diaryRecallFingerprint / viewSemanticFingerprint canonicalize a paid
// action's request into a stable hash that pins the operation id to ITS input — the same id
// replayed with a different input is caught (ErrOperationConflict) instead of returning the wrong
// committed response.
func recallFingerprint(memoryID string, rewriteText string) string {
	return actionFingerprint(string(PaidActionRecall), memoryID, rewriteText)
}

func diaryRecallFingerprint(diaryID string) string {
	return actionFingerprint(string(PaidActionDiaryRecall), diaryID)
}

// No stage part: the server derives the depth from the memory, so a replay issued after the memory
// rose a rung must still hash to the committed read rather than conflict with it.
func viewSemanticFingerprint(memoryID string) string {
	return actionFingerprint(string(PaidActionViewSemantic), memoryID)
}

func viewDiaryFingerprint(diaryID string) string {
	return actionFingerprint(string(PaidActionViewDiary), diaryID)
}

// actionFingerprint hashes length-prefixed parts so no field boundary is ambiguous ("ab"+"c" and
// "a"+"bc" hash differently).
func actionFingerprint(parts ...string) string {
	var b strings.Builder
	for _, part := range parts {
		b.WriteString(strconv.Itoa(len(part)))
		b.WriteByte(':')
		b.WriteString(part)
		b.WriteByte(0)
	}
	sum := sha256.Sum256([]byte(b.String()))
	return hex.EncodeToString(sum[:])
}

// writeReceipt encodes a use-case's committed result and inserts its receipt in the same
// transaction as the effects. Called once, last, so a receipt is written iff the whole paid
// action commits.
func (s *PaidActionService) writeReceipt(ctx context.Context, scope platform.UserScope, store PaidActionReceiptStore, receipt PaidActionReceipt, result any) error {
	response, err := encodeReceiptResponse(result)
	if err != nil {
		return err
	}
	receipt.Response = response
	return store.InsertPaidActionReceipt(ctx, scope, receipt)
}

func stringPtr(value string) *string {
	return &value
}

// replayIfReceipted is the paid actions' replay-before-anything step: a receipt with the same
// operation id and canonical input replays its stored response into out; a different input under the
// same id is a conflict. It runs right after the graph lock and BEFORE the consent gate, so a
// committed action's retry never spuriously demands consent and concurrent duplicates queue on the
// lock and replay the winner. It reports whether out now holds the replayed response.
func replayIfReceipted(ctx context.Context, scope platform.UserScope, tx PaidActionReceiptStore, kind PaidActionKind, operationID, fingerprint string, out any) (bool, error) {
	receipt, found, err := tx.GetPaidActionReceipt(ctx, scope, operationID)
	if err != nil {
		return false, err
	}
	response, replay, err := replayReceipt(receipt, found, kind, fingerprint)
	if err != nil || !replay {
		return false, err
	}
	return true, decodeReceiptResponse(response, out)
}
