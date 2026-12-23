# Security

## Reporting a hole

Do not open a public issue. There is no security address yet, so get in touch privately through the
maintainer's GitHub profile, [@Giftedx](https://github.com/Giftedx), and say that it is about
security. Say what is wrong, where, what someone could do with it, and how to see it happen.

One person looks after this. Expect a first answer within about a week.

## What is covered

The site as it is live at `https://ha.ggis.xyz/`, and the `main` branch it comes from. That includes
documents here that would lead someone into an unsafe setting.

The games have their own repositories. A hole in one belongs there, but the games share this site's
address, so if it reaches the hub or another game, report it here as well.

There are no accounts, no server code, no payments and no visitor data beyond three small records kept
in the visitor's own browser. How the site is protected is in
[docs/architecture.md](docs/architecture.md#security).
