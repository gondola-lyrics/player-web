## v0.3.1 (2026-12-26)

### Fixes

- **lyric-renderer:** preserve spring motion when target is unchanged ([6753db9](https://github.com/gondola-lyrics/player-web/commit/6753db9162f6133101b778076d829210a1ef12f0))
- **lyric-renderer:** disable interaction on interlude lines ([af06553](https://github.com/gondola-lyrics/player-web/commit/af06553944dda1d12e29c55b36f83e8c88be2386))
- **lyric-renderer:** disable interaction on faded inactive lines ([8d62237](https://github.com/gondola-lyrics/player-web/commit/8d62237b0eba690b8dba94cf2cc2a54342634e7a))
- **lyric-renderer:** prevent pixel snapping in spring emphasis animations ([eea5da0](https://github.com/gondola-lyrics/player-web/commit/eea5da0fec30f3668976ce42f38780f3fb86b474))

## v0.3.0 (2026-12-24)

### Breaking Changes

- **lyric-renderer:** pass a mode instance such as ListMode to LyricRenderer and manage mode config and line events on the mode instance ([d044518](https://github.com/gondola-lyrics/player-web/commit/d044518bce7051ac162212315d4f9c37b0a47dfe))
- **lyric:** public exports no longer keep old aliases; callers must update class and type imports ([115332e](https://github.com/gondola-lyrics/player-web/commit/115332ee55ac4dfbae2e07b0579bf7ea1769c2d3))

### Features

- **lyric-renderer:** add spring emphasis driver ([16c55a8](https://github.com/gondola-lyrics/player-web/commit/16c55a8a4524b4d19a6fc2f24b0421b02504a305))
- **lyric-renderer:** add emphasis trigger rules and syllable grouping ([e1e3cd3](https://github.com/gondola-lyrics/player-web/commit/e1e3cd31234154211692c95a01bc6b9b8308f73b))
- **lyric-renderer:** add customizable curve word emphasis effects ([13bab67](https://github.com/gondola-lyrics/player-web/commit/13bab67a06c9ede36842983cc5bd2615bf58c329))
- **lyric-renderer:** add emphasis groundwork and rework wipe padding ([9038299](https://github.com/gondola-lyrics/player-web/commit/90382994dc08e5847c27a9073c606885c7d9a592))
- **lyric-renderer:** add animated interlude dot indicator ([5ab1d95](https://github.com/gondola-lyrics/player-web/commit/5ab1d956a88a2976e248d246276739f5ddbaeac3))
- **lyric-renderer:** add lead scroll and transition gating ([2e2e548](https://github.com/gondola-lyrics/player-web/commit/2e2e54881ba2d73504f9e6c315656f23fbfd1140))
- **lyric-renderer:** add spring retarget and short-line compression ([fcb9b73](https://github.com/gondola-lyrics/player-web/commit/fcb9b7365e48fbb873694755c413833393caaa8d))
- **lyric-renderer:** add viewport cascade origin ([4060838](https://github.com/gondola-lyrics/player-web/commit/406083865e0441b9fc652952a3ea9df29e86927d))
- **lyric-renderer:** add adaptive spring scroll motion ([b94030c](https://github.com/gondola-lyrics/player-web/commit/b94030cfa595f0c3477420d43efcf8ae4c692d5a))
- **lyric-renderer:** add spring scroll driver ([714aa09](https://github.com/gondola-lyrics/player-web/commit/714aa093414534fa161c7f570245cd9ff9296768))
- **lyric-renderer:** add pluggable render mode protocol ([d044518](https://github.com/gondola-lyrics/player-web/commit/d044518bce7051ac162212315d4f9c37b0a47dfe))
- **lyric-renderer:** add staggered list scrolling ([ad2e3a3](https://github.com/gondola-lyrics/player-web/commit/ad2e3a3c893548b35ec2489e651dfaca3da0cc1b))
- **lyric-renderer:** add configurable container edge fade ([9a04dc5](https://github.com/gondola-lyrics/player-web/commit/9a04dc52338c1996dc5c6862b0b0675c58b902ef))
- **lyric-renderer:** add duet layout ([ac15c42](https://github.com/gondola-lyrics/player-web/commit/ac15c42c5cbbbafc9220be5ddbbe706477cc89a5))

### Fixes

- **lyric-renderer:** align emphasis drivers padding and glow color resolution ([a3cb9dd](https://github.com/gondola-lyrics/player-web/commit/a3cb9ddd43dd5dd285e9bad190b2e09f33bef12d))
- **lyric-renderer:** correct emphasis release and settling timing ([8087026](https://github.com/gondola-lyrics/player-web/commit/80870261f3f119834a75becc0fbcf528f29ce483))
- **lyric-renderer:** align interlude exit timing and early collapse ([e939b7e](https://github.com/gondola-lyrics/player-web/commit/e939b7e8ff80ee2c925aea59db926a4d7b445e9f))
- **lyric-renderer:** fix background expand transition ([380d36a](https://github.com/gondola-lyrics/player-web/commit/380d36ab54ab83106799d726b4239b863465d805))
- **lyric-renderer:** use rgba glow colors for smooth waapi interpolation ([5f5b58b](https://github.com/gondola-lyrics/player-web/commit/5f5b58b9afdf9dcfa7a42e3d724f89ddb3e978c4))
- **lyric-renderer:** preserve interlude animation across seek and pause ([eca96c5](https://github.com/gondola-lyrics/player-web/commit/eca96c5440e63c9219cac124596ef067a143482c))
- **lyric-renderer:** sync background expand delay with row spacing ([d2f513a](https://github.com/gondola-lyrics/player-web/commit/d2f513aeff6781308e3b375bc5b363979f1b8087))
- **lyric-renderer:** restore transitions for annotation and plain text lines ([f74630c](https://github.com/gondola-lyrics/player-web/commit/f74630c9853635d10bc85dd5d78cf222176c3f9f))
- **lyric-renderer:** reduce spring scroll jitter and batch mode updates ([7867a00](https://github.com/gondola-lyrics/player-web/commit/7867a007d831de9d7ae5dc83c1758fdb239b8b5b))
- **lyric-renderer:** stop old transitions when scroll animation is disabled ([ecbc538](https://github.com/gondola-lyrics/player-web/commit/ecbc538731680bcb71e7c97e7659e943b16151d2))

### Performance

- **lyric-renderer:** support in-place emphasis config hot reload ([411f824](https://github.com/gondola-lyrics/player-web/commit/411f824fa18d81a63c23068852bf69a0e9a42a5f))
- **lyric-renderer:** centralize non-inherited row style updates ([a6e4f47](https://github.com/gondola-lyrics/player-web/commit/a6e4f479b1083f237f8d46b20a684aa79aebb4ed))
- **lyric-renderer:** mount word highlight masks only on active rows ([85e12e3](https://github.com/gondola-lyrics/player-web/commit/85e12e3ed127f85ccdcc3203f63eddc5b4160d41))
- **lyric-renderer:** remove permanent compositing hints from text elements ([39b6f56](https://github.com/gondola-lyrics/player-web/commit/39b6f56306ebcfce2753b334e8c780eaa94b968d))
- **lyric-renderer:** batch mask reads and incrementalize list updates ([ea5b356](https://github.com/gondola-lyrics/player-web/commit/ea5b3561d3cf491dde70c62cc43773b466758bb6))

### Refactoring

- **lyric-renderer:** rename and document spring solver constants ([aa141b7](https://github.com/gondola-lyrics/player-web/commit/aa141b7b599acbed72280cfd81fe1260dfe948e8))
- **lyric-renderer:** extract list scroll subsystem from layout ([9abc4d0](https://github.com/gondola-lyrics/player-web/commit/9abc4d0dc80620ac7e613e25ab56169c729c7d17))
- **lyric:** flatten module layout and simplify public names ([115332e](https://github.com/gondola-lyrics/player-web/commit/115332ee55ac4dfbae2e07b0579bf7ea1769c2d3))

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
