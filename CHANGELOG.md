## v0.2.0 (2026-12-08)

### Features

- **lyric-dom:** add configurable line text selection ([fb10096](https://github.com/gondola-lyrics/player-web/commit/fb10096a33605b19196eb9167a078569eadf0e04))
- **lyric-dom:** add configurable line hover and press backgrounds ([bc99909](https://github.com/gondola-lyrics/player-web/commit/bc99909415a0c7ad80dde5f9ae959fbe9a86686b))
- **lyric-dom:** add line interaction configuration ([ab66779](https://github.com/gondola-lyrics/player-web/commit/ab66779fe524abb7940d76f31c7310a843fb8794))
- **lyric-dom:** add configurable background collapse ([3593878](https://github.com/gondola-lyrics/player-web/commit/3593878fad3c738d0af01f39cce07df81bf8e98b))
- **lyric-dom:** add configurable translation and romanization rows ([50aa8ee](https://github.com/gondola-lyrics/player-web/commit/50aa8eee43972248ca349ad5f3eac18e66539b4f))
- **lyric-dom:** add configurable line blur effect ([e194b64](https://github.com/gondola-lyrics/player-web/commit/e194b64087969344991e10f6c64d61c4d8c51c66))
- **lyric-dom:** require manual refresh after mounting ([8feba8b](https://github.com/gondola-lyrics/player-web/commit/8feba8b5b550add25a7369e44b692984efa0c77d))

### Fixes

- **lyric-dom:** extend word masks to cover glyph overhang ([4126c35](https://github.com/gondola-lyrics/player-web/commit/4126c35ffd3bfac3e1ceedf9c0b6be9deace4d57))
- **lyric-dom:** prevent word masks from clipping text ([01ad7d0](https://github.com/gondola-lyrics/player-web/commit/01ad7d0c0705f168b3c8825868199cb845e34f7c))
- **lyric-dom:** keep background highlights active with main line ([17b2481](https://github.com/gondola-lyrics/player-web/commit/17b24818cde77adf17455553d8b6d31fe834b131))
- **lyric-dom:** stabilize word float animation ([6327dc9](https://github.com/gondola-lyrics/player-web/commit/6327dc993558f54485ec862f9abb6062b893de8c))

### Refactoring

- **lyric-dom:** simplify configuration types ([ad18c15](https://github.com/gondola-lyrics/player-web/commit/ad18c15fc43a9ffb89641130162d8420f90e68a8))
- **lyric-dom:** move line alignment into css ([3bec1b0](https://github.com/gondola-lyrics/player-web/commit/3bec1b0983e96dd7cdb0f52700ec0191eac68228))
- **lyric-dom:** use classes instead of data attributes ([62abd49](https://github.com/gondola-lyrics/player-web/commit/62abd49001385ee8945e499530289f856915aca7))
- reorganize lyric modules and build entry points ([2241422](https://github.com/gondola-lyrics/player-web/commit/2241422155497d2eb64a9e41bdf7a0a839a9604e))

### Documentation

- **lyric-dom:** document public configuration fields ([591dcad](https://github.com/gondola-lyrics/player-web/commit/591dcad55ba4b31e8311d4148a7f93053355ad61))
- update readme ([92a42f0](https://github.com/gondola-lyrics/player-web/commit/92a42f0de96c74be966d65ed8af65f21244b2e04))

## v0.1.0 (2026-12-02)

### Features

- **lyric-dom:** add configurable word float animation ([a7fd551](https://github.com/gondola-lyrics/player-web/commit/a7fd55109c8e7d9d41e6a1a9999ef8c58da85d70))
- **lyric-dom:** add lyric scroll animation ([9eef48e](https://github.com/gondola-lyrics/player-web/commit/9eef48e907eac534d3b4b7b506c6d6c1d3f67afe))
- **lyric-dom:** add word rendering and animations ([0ea8018](https://github.com/gondola-lyrics/player-web/commit/0ea8018ea6a9f2185b88b263ccaad2fefe8c2aa2))
- **lyric-dom:** add line rendering and scrolling ([5fa1a6a](https://github.com/gondola-lyrics/player-web/commit/5fa1a6aa52d7280cdcce7fcf19f8d613e9fa92a8))
- **lyric-dom:** add dom renderer ([eb1c259](https://github.com/gondola-lyrics/player-web/commit/eb1c2599811db468dbb8f33b68e116988b5f71b2))
- **lyric-core:** implement lyric playback ([00ae238](https://github.com/gondola-lyrics/player-web/commit/00ae2383ccb6ceb6652786932885db88cf4051e7))
- **utils:** add config and event helpers ([22431ca](https://github.com/gondola-lyrics/player-web/commit/22431ca5d559db473e9e87f5b382f4486890aa83))
- support shared configuration with fallbacks ([5d22cab](https://github.com/gondola-lyrics/player-web/commit/5d22cabff916c6699fc6a3333ec7080ee2dfe7da))

### Fixes

- **script:** limit changelog history to release tag ancestry ([2078472](https://github.com/gondola-lyrics/player-web/commit/20784722cceb3f91ed9312e60ae9e7c56b4098b3))
- **utils:** validate configuration before updates ([c16bde2](https://github.com/gondola-lyrics/player-web/commit/c16bde2290c0489559b93f647609c81b3b5b7256))

### Refactoring

- **lyric-dom:** restructure component modules ([9114b97](https://github.com/gondola-lyrics/player-web/commit/9114b9743c74ec3d27a744d98c16c788e06dd2d2))
- **lyric-dom:** accept full player instances ([7e48975](https://github.com/gondola-lyrics/player-web/commit/7e489752eb8a0deca38f829a86ff405ccc67a1d5))
- **lyric-dom:** restructure lyric display configuration ([21057c0](https://github.com/gondola-lyrics/player-web/commit/21057c008452fdb2445e34790473afd310d7b7b5))
- **lyric-dom:** centralize runtime style updates ([a24b0fc](https://github.com/gondola-lyrics/player-web/commit/a24b0fccc7279fd349145ba6bc0324b18d4b6258))
- **lyric-dom:** separate line composition from content rendering ([ed6227e](https://github.com/gondola-lyrics/player-web/commit/ed6227e67c92ebef0650accb5a0e56c62a5faf2d))
- **lyric-dom:** separate line rendering from word rendering ([201723e](https://github.com/gondola-lyrics/player-web/commit/201723e000b2a8c1f39d5b5d642dd71d55cd7e34))
- **lyric-dom:** centralize css class names ([a670ac7](https://github.com/gondola-lyrics/player-web/commit/a670ac71e8fe36cdabbc68ca16bd1217c51e3753))
- **lyric-dom:** split dom and common modules ([5a9865a](https://github.com/gondola-lyrics/player-web/commit/5a9865ad8403a8d44240b61118e5b5e023e23988))
- **lyric-core:** reorganize player internals ([9bd212c](https://github.com/gondola-lyrics/player-web/commit/9bd212c57a9947fcc6383eb7785d0547c5976af9))
- **lyric-core:** extract standalone merger ([8d697cc](https://github.com/gondola-lyrics/player-web/commit/8d697ccf29f672a911421f8d3c8d2879c9a92388))
- **lyric-core:** remove redundant void return annotations ([7aef9d0](https://github.com/gondola-lyrics/player-web/commit/7aef9d0744d13054242aebb4f20fc0e1c9becdac))
- simplify configuration update logic ([d77f8db](https://github.com/gondola-lyrics/player-web/commit/d77f8dbcecd30959eb318e9b3ad68160a1bb4707))
- migrate data model to 2.0.0 ([7c5f39e](https://github.com/gondola-lyrics/player-web/commit/7c5f39e9702ea8e7336e06f994029c6da1cb031a))
- rename dom module ([3512419](https://github.com/gondola-lyrics/player-web/commit/35124191600c07b238567800250355cc5fae1a98))

### Documentation

- refine public api comments ([32f305f](https://github.com/gondola-lyrics/player-web/commit/32f305f6cc5822a6e081bcf6c2abe850a3f8308a))
