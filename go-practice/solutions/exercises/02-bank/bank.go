// Package bank models a simple account balance held in pence.
package bank

import (
	"errors"
	"fmt"
)

// Sentinel errors. Callers check for them with errors.Is, so they can still
// match after we wrap them with extra context.
var (
	// ErrInvalidAmount means the amount was zero or negative.
	ErrInvalidAmount = errors.New("bank: amount must be greater than zero")
	// ErrInsufficientFunds means a withdrawal or transfer would overdraw the account.
	ErrInsufficientFunds = errors.New("bank: insufficient funds")
)

// Account holds a balance in pence. Using an integer number of pence (not a
// float64 of pounds) avoids rounding errors: 0.1 + 0.2 != 0.3 in floating point.
//
// The zero value is an empty account ready to use. Account is not safe for
// concurrent use.
type Account struct {
	balance int64
}

// Balance returns the current balance in pence.
//
// It has a pointer receiver like the other methods: mixing value and pointer
// receivers on one type is confusing, and reviewers will flag it.
func (a *Account) Balance() int64 {
	return a.balance
}

// Deposit adds amount pence to the account. It returns an error wrapping
// ErrInvalidAmount if amount <= 0.
func (a *Account) Deposit(amount int64) error {
	if amount <= 0 {
		return fmt.Errorf("deposit %d: %w", amount, ErrInvalidAmount)
	}
	a.balance += amount
	return nil
}

// Withdraw removes amount pence from the account. It returns an error
// wrapping ErrInvalidAmount if amount <= 0, or ErrInsufficientFunds if the
// balance is too low. On error the balance is unchanged.
func (a *Account) Withdraw(amount int64) error {
	if amount <= 0 {
		return fmt.Errorf("withdraw %d: %w", amount, ErrInvalidAmount)
	}
	if amount > a.balance {
		return fmt.Errorf("withdraw %d from balance %d: %w", amount, a.balance, ErrInsufficientFunds)
	}
	a.balance -= amount
	return nil
}

// Transfer moves amount pence from one account to another. If it returns an
// error, neither account has changed.
func Transfer(from, to *Account, amount int64) error {
	// Check everything that can fail *before* changing anything. That way we
	// never need to "undo" half a transfer.
	if amount <= 0 {
		return fmt.Errorf("transfer %d: %w", amount, ErrInvalidAmount)
	}
	if amount > from.balance {
		return fmt.Errorf("transfer %d from balance %d: %w", amount, from.balance, ErrInsufficientFunds)
	}
	from.balance -= amount
	to.balance += amount
	return nil
}
