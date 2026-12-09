# pixel-whip

A Claude Code mod for the desktop app's Code tab. An orange pixel Claude bot
stands left of the message box and a boss with a whip stands right of it.
While Claude works, the boss lashes the bot over the top of the box and yells;
the bot answers ("DẠ DẠ DẠ!", "EM LÀM ĐÂY!", ...). At rest the bot types on a laptop and the boss
sips coffee.

## Turn it on or off

- `/whip off` hides the scene in every session, `/whip on` brings it back,
  `/whip` alone flips it.
- Or disable the plugin itself: `claude plugin disable pixel-whip`
  (and `enable` to bring it back).

## Install

At the prompt of a terminal session:

```
/plugin install pixel-whip --marketplace DungNguyen05/pixel-whip
```

From a shell:

```
claude plugin install pixel-whip --marketplace DungNguyen05/pixel-whip
```

In the desktop app, where `/plugin` does not run: click + next to the prompt
box, then Plugins, Add marketplace with `DungNguyen05/pixel-whip`, then Add
plugin.

The scene draws in the desktop app's Code tab; the terminal has no room beside
its prompt and draws nothing.

The yells and replies are the `YELLS` and `REPLIES` lists in `hooks/whip.tsx`.
