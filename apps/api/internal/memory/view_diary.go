package memory

import (
	"context"
	"errors"
	"strings"

	"github.com/cosimosi/api/internal/platform"
)

// ViewDiary use-case (DIARY-29) — the paid read of an original diary's immutable body. It is the
// diary twin of ViewSemantic with three differences: the target is a Diary, it takes no graph lock
// and advances no universe revision (MEM-14), and its receipt stores no body (DIARY-29, MEM-20):
// a replay reads the body again from the immutable Diary. The only write is the Twinkle debit and
// its body-free receipt; it records no achievement progress and takes no sync consent.

// ErrViewDiaryNotFound is returned when the diary is missing, another user's, released, or the
// id is empty. A first read and a replay get the same answer, and neither charges.
var ErrViewDiaryNotFound = errors.New("view diary target not found")

// DiaryBodyReader is the consumer-owned port that loads a diary's immutable body, per-user scoped.
// A missing, another user's or released diary returns ErrViewDiaryNotFound.
type DiaryBodyReader interface {
	DiaryBody(ctx context.Context, scope platform.UserScope, diaryID string) (string, error)
}

// ViewDiaryRepo runs the diary-view transaction: the receipt lookup, the body read, the Twinkle
// spend and the receipt insert commit together.
type ViewDiaryRepo interface {
	InViewDiaryTx(ctx context.Context, fn func(tx ViewDiaryTx) error) error
}

// ViewDiaryTx is the narrow surface a paid diary read consumes. It deliberately exposes no graph
// lock, no clock and no write beyond the receipt, so a view cannot express a mutation.
type ViewDiaryTx interface {
	EconomyTx
	DiaryBodyReader
	PaidActionReceiptStore
}

// ViewDiarySpendIntent is the diary read's intent: kind view_diary, the target diary and the client
// operation id. It carries no price; the gate prices the kind.
func ViewDiarySpendIntent(operationID string, diaryID string) SpendIntent {
	return SpendIntent{Kind: SpendKindViewDiary, DiaryID: diaryID, OperationID: operationID}
}

// ViewDiaryResult is the reader's return: the diary's body, verbatim.
type ViewDiaryResult struct {
	Body string
}

// ViewDiary debits the original-diary read and returns the immutable body in one transaction. The
// same operation id answers again with the body re-read and no second debit or receipt.
func (s *PaidActionService) ViewDiary(ctx context.Context, scope platform.UserScope, operationID string, diaryID string) (ViewDiaryResult, error) {
	if scope.UserID() == "" {
		return ViewDiaryResult{}, ErrScopeRequired
	}
	if strings.TrimSpace(operationID) == "" {
		return ViewDiaryResult{}, ErrOperationIDRequired
	}
	if diaryID == "" {
		return ViewDiaryResult{}, ErrViewDiaryNotFound
	}
	fingerprint := viewDiaryFingerprint(diaryID)

	var result ViewDiaryResult
	err := s.viewDiaries.InViewDiaryTx(ctx, func(tx ViewDiaryTx) error {
		var receipt diaryViewReceipt
		replayed, err := replayIfReceipted(ctx, scope, tx, PaidActionViewDiary, operationID, fingerprint, &receipt)
		if err != nil {
			return err
		}
		// Read the body for a first read and a replay alike: a diary that is gone or released
		// answers ErrViewDiaryNotFound either way and never charges.
		body, err := tx.DiaryBody(ctx, scope, diaryID)
		if err != nil {
			return err
		}
		result = ViewDiaryResult{Body: body}
		if replayed {
			return nil
		}
		if err := tx.SpendMemory(ctx, scope, ViewDiarySpendIntent(operationID, diaryID)); err != nil {
			return err
		}
		// No graph lock serializes concurrent duplicates of one operation; they serialize on the
		// ledger's dedup-keyed append instead (ON CONFLICT DO NOTHING). The loser's spend applies
		// no second debit and it then finds the winner's committed receipt here, so it returns the
		// body without writing a second receipt.
		if replayed, err := replayIfReceipted(ctx, scope, tx, PaidActionViewDiary, operationID, fingerprint, &receipt); err != nil || replayed {
			return err
		}
		return s.writeReceipt(ctx, scope, tx, PaidActionReceipt{
			OperationID:        operationID,
			Kind:               PaidActionViewDiary,
			RequestFingerprint: fingerprint,
			DiaryID:            stringPtr(diaryID),
		}, diaryViewReceipt{})
	})
	if err != nil {
		return ViewDiaryResult{}, err
	}
	return result, nil
}
