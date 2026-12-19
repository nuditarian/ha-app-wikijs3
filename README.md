# Wiki.js 3 Home Assistant app repository

Home Assistant app that runs [Wiki.js 3](https://js.wiki), the next generation
open source wiki, by wrapping the official Wiki.js image with as little on top
as possible.

Apps documentation: <https://contributors.home-assistant.io/apps/>

[![Open your Home Assistant instance and show the app store with a specific repository URL pre-filled.](https://my.home-assistant.io/badges/supervisor_store.svg)](https://my.home-assistant.io/redirect/supervisor_store/?repository_url=https%3A%2F%2Fgithub.com%2Fnuditarian%2Fha-app-wikijs3)

## Apps

This repository contains the following apps

### [Wiki.js 3](./wikijs3)

![Supports aarch64 Architecture][aarch64-shield]
![Supports amd64 Architecture][amd64-shield]

_Wiki.js 3 on an external PostgreSQL database._

<!--

Notes to developers:
- While developing comment out the 'image' key from 'wikijs3/config.yaml' to make the supervisor build the app locally.
  - Remember to put this back when pushing up your changes.
- When you merge to the 'main' branch a new build is triggered.
  - Keep 'version' in 'wikijs3/config.yaml' equal to the Wiki.js tag in 'BUILD_FROM' in 'wikijs3/Dockerfile'.
  - Add a matching entry to 'wikijs3/CHANGELOG.md'.
  - The first time this runs you might need to make the image public on the GitHub container registry.
  - You may also need to adjust the GitHub Actions configuration (Settings > Actions > General > Workflow > Read & Write).
 -->

[aarch64-shield]: https://img.shields.io/badge/aarch64-yes-green.svg
[amd64-shield]: https://img.shields.io/badge/amd64-yes-green.svg
