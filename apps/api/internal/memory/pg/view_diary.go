package pg

import (
	"context"
	"errors"

	dbgen "github.com/cosimosi/api/db/gen"
	"github.com/cosimosi/api/internal/memory"
	"github.com/cosimosi/api/internal/platform"
	"github.com/jackc/pgx/v5"
)

// DiaryBody implements memory.DiaryBodyReader: the paid original-diary read (DIARY-29). Per-user
// scoped; a missing, other-user or released diary is the canonical not-found.
func (s Store) DiaryBody(ctx context.Context, scope platform.UserScope, diaryID string) (string, error) {
	if err := s.ready(scope); err != nil {
		return "", err
	}
	body, err := s.queries.LoadDiaryBody(ctx, dbgen.LoadDiaryBodyParams{
		UserID:  scope.UserID(),
		DiaryID: diaryID,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return "", memory.ErrViewDiaryNotFound
	}
	if err != nil {
		return "", err
	}
	return body, nil
}
