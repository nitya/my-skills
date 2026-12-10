# workspace

Clone the repos you want to make social videos from into this folder. Git ignores everything here
except this README, so cloned repos never become part of `my-skills`.

```bash
git clone https://github.com/OWNER/REPO workspace/REPO
node skills/social-video-posts/engine/cli.mjs init --project workspace/REPO/social
```

See [step 11 of the tutorial](../skills/social-video-posts/TUTORIAL.md#11-make-videos-from-your-own-repo).
Download anything you want to keep before deleting your Codespace.
