package bank

import (
	"errors"
	"testing"
)

// newAccount returns an account holding balance pence.
func newAccount(t *testing.T, balance int64) *Account {
	t.Helper()
	a := &Account{}
	if balance > 0 {
		if err := a.Deposit(balance); err != nil {
			t.Fatalf("setup: Deposit(%d) returned %v; Deposit must work before the other tests can run", balance, err)
		}
	}
	return a
}

func TestZeroValueAccount(t *testing.T) {
	var a Account
	if got := a.Balance(); got != 0 {
		t.Errorf("a new Account should have balance 0, got %d", got)
	}
}

func TestDeposit(t *testing.T) {
	tests := []struct {
		name        string
		start       int64
		amount      int64
		wantBalance int64
		wantErr     error
	}{
		{"deposit into empty account", 0, 500, 500, nil},
		{"deposit adds to balance", 1000, 250, 1250, nil},
		{"one penny", 0, 1, 1, nil},
		{"zero is rejected", 1000, 0, 1000, ErrInvalidAmount},
		{"negative is rejected", 1000, -50, 1000, ErrInvalidAmount},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			a := newAccount(t, tt.start)
			err := a.Deposit(tt.amount)
			checkErr(t, "Deposit", err, tt.wantErr)
			if got := a.Balance(); got != tt.wantBalance {
				t.Errorf("after Deposit(%d) on %d, balance = %d, want %d", tt.amount, tt.start, got, tt.wantBalance)
			}
		})
	}
}

func TestWithdraw(t *testing.T) {
	tests := []struct {
		name        string
		start       int64
		amount      int64
		wantBalance int64
		wantErr     error
	}{
		{"withdraw some", 1000, 300, 700, nil},
		{"withdraw everything", 1000, 1000, 0, nil},
		{"one penny too much", 1000, 1001, 1000, ErrInsufficientFunds},
		{"from empty account", 0, 1, 0, ErrInsufficientFunds},
		{"zero is rejected", 1000, 0, 1000, ErrInvalidAmount},
		{"negative is rejected", 1000, -1, 1000, ErrInvalidAmount},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			a := newAccount(t, tt.start)
			err := a.Withdraw(tt.amount)
			checkErr(t, "Withdraw", err, tt.wantErr)
			if got := a.Balance(); got != tt.wantBalance {
				t.Errorf("after Withdraw(%d) on %d, balance = %d, want %d (a failed withdrawal must not change the balance)",
					tt.amount, tt.start, got, tt.wantBalance)
			}
		})
	}
}

func TestTransfer(t *testing.T) {
	tests := []struct {
		name     string
		fromBal  int64
		toBal    int64
		amount   int64
		wantFrom int64
		wantTo   int64
		wantErr  error
	}{
		{"moves money", 1000, 200, 300, 700, 500, nil},
		{"moves the whole balance", 1000, 0, 1000, 0, 1000, nil},
		{"insufficient funds changes nothing", 100, 200, 101, 100, 200, ErrInsufficientFunds},
		{"zero changes nothing", 100, 200, 0, 100, 200, ErrInvalidAmount},
		{"negative changes nothing", 100, 200, -100, 100, 200, ErrInvalidAmount},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			from := newAccount(t, tt.fromBal)
			to := newAccount(t, tt.toBal)
			err := Transfer(from, to, tt.amount)
			checkErr(t, "Transfer", err, tt.wantErr)
			if got := from.Balance(); got != tt.wantFrom {
				t.Errorf("from balance = %d, want %d", got, tt.wantFrom)
			}
			if got := to.Balance(); got != tt.wantTo {
				t.Errorf("to balance = %d, want %d (a failed transfer must change neither account)", got, tt.wantTo)
			}
		})
	}

	t.Run("total money is conserved", func(t *testing.T) {
		a := newAccount(t, 5000)
		b := newAccount(t, 5000)
		for _, amt := range []int64{100, 2500, 9999, 1, 0, -5, 4000} {
			_ = Transfer(a, b, amt)
			_ = Transfer(b, a, amt/2)
		}
		if total := a.Balance() + b.Balance(); total != 10000 {
			t.Errorf("after many transfers the total is %d, want 10000: money was created or destroyed", total)
		}
	})
}

func TestErrorsAreWrappedWithContext(t *testing.T) {
	a := newAccount(t, 100)
	err := a.Withdraw(250)
	if err == nil {
		t.Fatal("Withdraw(250) from 100 should fail")
	}
	if err == ErrInsufficientFunds {
		t.Errorf("Withdraw returned the bare sentinel %q; wrap it with fmt.Errorf(\"...: %%w\", ...) to add the amount so logs are useful", err)
	}
	if !errors.Is(err, ErrInsufficientFunds) {
		t.Errorf("errors.Is(err, ErrInsufficientFunds) = false for %q; wrap with %%w, not %%v", err)
	}
}

// checkErr fails the test if err doesn't match want (nil means "no error").
func checkErr(t *testing.T, op string, err, want error) {
	t.Helper()
	switch {
	case want == nil && err != nil:
		t.Fatalf("%s returned unexpected error: %v", op, err)
	case want != nil && err == nil:
		t.Fatalf("%s returned nil error, want one matching %v", op, want)
	case want != nil && !errors.Is(err, want):
		t.Fatalf("%s returned %v; errors.Is(err, %v) should be true", op, err, want)
	}
}
