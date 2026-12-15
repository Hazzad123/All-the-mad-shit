# Drill: Git rescue missions

**Practises:** On the Job → *Git in a Team*; Project Bootcamp → *QA, Environments & Releases*.

## Setup

From `go-practice/`:

```bash
bash drills/03-git-rescue/setup.sh
cd drills/03-git-rescue/playground
git log --oneline --graph --all
```

The script builds a small repository with a `main` branch, a feature branch, a release branch and a hotfix branch. Run it again any time to start over: nothing you do here touches the real project. (`check.sh` is deliberately left untracked; you’ll use it in mission 4.)

## Missions

1. **Read the map.** How many commits are on `main`? Which branches exist, and where did each one split from `main`?
2. **Catch up with a rebase.** Switch to `feature/JH-512-max-attempts` and rebase it onto `main`. There will be a conflict. Resolve it so the file keeps **both** changes (main’s version of the comments *and* the new `MaxAttempts` setting), then continue the rebase. (Mission 4 fixes the resend limit itself.)
3. **Hotfix the release.** The release branch `release/1.4` needs the subject-line fix from `hotfix/subject-typo`, and nothing else from `main`. Get just that commit onto the release branch.
4. **Find the bug.** Somewhere on `main`, `ResendLimitSeconds` changed from 30 to 3. Use `git bisect` with `./check.sh` (exit 0 = good, 1 = bad) to find the commit that did it. Which commit message hides the bug?
5. **Undo it safely.** `main` is shared, so don’t rewrite history: undo just that commit on `main` so the limit is 30 again, keeping the other changes in it.
6. **Put work aside.** On `main`, change `README.md` without committing, switch to `release/1.4`, come back, and get your change back.
7. **Recover from disaster.** On `main`, run `git reset --hard HEAD~2` (it "loses" two commits). Get them back.

## Hints

- `git log --oneline --graph --all` and `git branch -a`.
- Conflicts: `git status`, edit, remove `<<<<<<<`, `=======`, `>>>>>>>`, then `git add` and `git rebase --continue`. `git rebase --abort` gets you out.
- `git cherry-pick <commit>`, where `<commit>` can be a branch name to mean its latest commit.
- `git bisect start <bad> <good>`, then `git bisect run ./check.sh`. Finish with `git bisect reset`.
- `git revert <commit>`; `git stash` / `git stash pop`; `git reflog`.

## Stretch

- Do mission 2 again with `git merge main` instead of rebasing, and compare the two `git log --graph` pictures.
- Squash the feature branch’s commits into one with `git rebase -i main`.
- Write a better `check.sh` that runs `go vet` and fails on any change to the resend limit.
