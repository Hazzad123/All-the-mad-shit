# Git rescue missions: answers

Commit hashes are different every time you run `setup.sh`, so these answers use commit messages.

**1. Read the map.** `main` has **8 commits**. Branches:
- `release/1.4` and `feature/JH-512-max-attempts` split from "Add README" (3rd commit)
- `hotfix/subject-typo` has one commit on top of `main`
```bash
git log --oneline --graph --all
git rev-list --count main
```

**2. Rebase with a conflict.**
```bash
git switch feature/JH-512-max-attempts
git rebase main          # stops: conflict in config.go
git status               # shows config.go as "both modified"
# edit config.go: keep main's comment wording AND the MaxAttempts function; remove the markers
git add config.go
git rebase --continue
git log --oneline --graph --all   # the feature commit now sits on top of main
```
The conflict happens because both branches changed the same lines of `config.go`. The resolved file has `ResendLimitSeconds`, `MaxAttempts` and `LinkTTLDays`.

**3. Hotfix the release.**
```bash
git switch release/1.4
git cherry-pick hotfix/subject-typo
grep inviteSubject email.go   # "Your new medicine: how can we help?"
```
Merging `main` would also bring every unreleased change, which is exactly what a release branch must avoid.

**4. Find the bug.** The culprit is **"Tidy config helper comments"**: a harmless-sounding commit that also changed `return 30` to `return 3`.
```bash
git switch main
git bisect start main $(git rev-list --max-parents=0 main)
git bisect run ./check.sh
git bisect reset
```
Lesson: commit messages describe intent, not everything that changed. Review diffs, not just titles.

**5. Undo it safely.**
```bash
git revert --no-edit <hash of "Tidy config helper comments">
./check.sh && echo fixed
```
`revert` adds a new commit undoing that one. It doesn’t rewrite history teammates already have. (In real life you might fix just the one line in a new commit instead, keeping the comment tidy-up.)

**6. Put work aside.**
```bash
echo "draft" >> README.md
git stash
git switch release/1.4
git switch main
git stash pop
```

**7. Recover from disaster.**
```bash
git reset --hard HEAD~2     # oops
git reflog                  # find the line just before the reset, e.g. "HEAD@{1}"
git reset --hard HEAD@{1}
git log --oneline -3        # the commits are back
```
`reflog` remembers where your branch pointed for weeks, so almost nothing in Git is truly lost.
