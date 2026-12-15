// Package bank models a simple account balance held in pence.
package bank

import (
	"errors"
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
func (a *Account) Balance() int64 {
	// TODO: return the balance.
	return 0
}

// Deposit adds amount pence to the account. It returns an error wrapping
// ErrInvalidAmount if amount <= 0.
func (a *Account) Deposit(amount int64) error {
	// TODO: validate amount, then add it to the balance.
	return errors.New("not implemented")
}

// Withdraw removes amount pence from the account. It returns an error
// wrapping ErrInvalidAmount if amount <= 0, or ErrInsufficientFunds if the
// balance is too low. On error the balance is unchanged.
func (a *Account) Withdraw(amount int64) error {
	// TODO: validate amount, check the balance, then subtract.
	return errors.New("not implemented")
}

// Transfer moves amount pence from one account to another. If it returns an
// error, neither account has changed.
func Transfer(from, to *Account, amount int64) error {
	// TODO: check everything that can fail before changing either account.
	return errors.New("not implemented")
}
