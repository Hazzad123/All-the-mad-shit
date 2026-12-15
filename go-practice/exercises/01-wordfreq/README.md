# 01 · wordfreq: count words in support tickets

**Keystone lessons (Go in Practice):** Slices & Maps Without Surprises (`go-slices-maps`), Table-Driven Tests (`go-test-basics`), Generics, When They Help (`go-generics`, for the `slices` and `cmp` packages).

## Context

At Juniper Health the support team wants a quick "what are people complaining about?" panel. Product has asked for the most common words in this week's support tickets. Before anyone builds a dashboard, you've been asked to write the small, well-tested function that does the counting.

## What to build

In `exercises/01-wordfreq/wordfreq.go`:

```go
type WordCount struct {
    Word  string
    Count int
}

func Count(text string) map[string]int
func Top(counts map[string]int, n int) []WordCount
```

- `Count` lower-cases words and splits on anything that isn't a letter, a digit, or an apostrophe **inside** a word. `"Don't"` is one word (`don't`); `'quoted'` is `quoted`. It never returns a nil map.
- `Top` returns the `n` most common words: highest count first, ties broken alphabetically. `n` larger than the number of words returns them all; `n <= 0` returns an empty slice. It must not change the map it's given.

## Acceptance criteria

`TestCount`:

| Input | Expected |
|---|---|
| `""` | `{}` (empty, not nil) |
| `"hello"` | `{hello: 1}` |
| `"Hello hello HELLO"` | `{hello: 3}` |
| `"Hi, there! Hi?"` | `{hi: 2, there: 1}` |
| `"route 66, route 66"` | `{route: 2, 66: 2}` |
| `"Don't stop, don't"` | `{don't: 2, stop: 1}` |
| `"'quoted' words"` | `{quoted: 1, words: 1}` |
| `"well-known"` | `{well: 1, known: 1}` |
| `"one\ttwo\nthree  one"` | `{one: 2, two: 1, three: 1}` |
| `"Café café naïve"` | `{café: 2, naïve: 1}` |
| `"... !!! ''' ---"` | `{}` |

`TestTop`, with counts `go: 5, code: 3, test: 3, api: 3, deploy: 1`:

| n | Expected |
|---|---|
| 1 | `[go 5]` |
| 4 | `[go 5] [api 3] [code 3] [test 3]` |
| 10 | all five, `deploy 1` last |
| 0 | `[]` |
| -3 | `[]` (no panic) |
| any | the input map is unchanged |
| 3, empty map | `[]` |
| 2, `Count("the cat and the hat and the bat")` | `[the 3] [and 2]` |

## How to run

From `go-practice/`:

```bash
go test ./exercises/01-wordfreq/
go test -v -run TestTop ./exercises/01-wordfreq/
```

## Hints

1. Reading a key that isn't in a map gives the zero value, so `counts[word]++` works even the first time you see a word.
2. `strings.FieldsFunc` splits a string wherever your function returns `true`. Which runes should split?
3. `unicode.IsLetter` and `unicode.IsDigit` handle accented letters; checking `'a' <= r && r <= 'z'` doesn't.
4. Keep apostrophes while splitting, then use `strings.Trim(word, "'")` to remove the ones at the edges. Skip words that end up empty.
5. For `Top`, copy the map into a `[]WordCount` and sort it with `slices.SortFunc`. `cmp.Compare(b.Count, a.Count)` sorts counts high to low. Then compare words when the counts are equal.

## What to search for

- "golang split string on non letters"
- "golang strings.FieldsFunc example"
- "golang sort slice of structs by two fields"
- "golang map iteration order random"
- Docs: pkg.go.dev/strings, pkg.go.dev/unicode, pkg.go.dev/slices, pkg.go.dev/cmp

## Stretch goals

- Ignore common "stop words" (`the`, `and`, `a`) passed in as a `map[string]bool`.
- Write a `CountReader(r io.Reader)` that uses `bufio.Scanner` so it can handle a 2 GB log without loading it all into memory.
- Add a benchmark (`BenchmarkCount`) and try to reduce allocations.

## What you'll have learned

- Maps in Go: zero values on read, `++` on missing keys, and why iteration order is random.
- Splitting text properly with `strings` and `unicode`.
- Sorting a slice by more than one field with `slices.SortFunc` and `cmp.Compare`.
- Guarding edge cases (`n` too big, negative, empty input) so code doesn't panic.
