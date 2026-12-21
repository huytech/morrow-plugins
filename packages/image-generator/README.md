# Morrow Image Generator

Standalone image-generation plugin for Morrow. It is adapted from
`@luyanci/dsh-image-generator` 0.3.2 and remains outside the Desktop and core
dependency closures.

## Features

- OpenAI-compatible `/images/generations` providers
- OpenAI-compatible image editing through multipart, JSON, chat, or generation endpoints
- xAI and Gemini image API formats inherited from the upstream plugin
- synchronous and task-based asynchronous gateways
- generated files saved under `generate/image` in the active workspace
- inline image attachments and previews in Morrow conversations
- API keys stored through the Morrow credential service

## Build

From the Morrow repository root:

```powershell
.\plugins\build-plugin.ps1 image-generator
```

The package is written to:

```text
plugins/image-generator/huytech-morrow-image-generator-0.1.6.tgz
```

## Install

Install the package from Morrow's Plugins page, or with the DSH CLI:

```powershell
dsh plugin --profile next add file:C:/path/to/huytech-morrow-image-generator-0.1.6.tgz
```

Restart Morrow after installation. Open Settings > Image generation to add an
image provider and select the active model in the plugin configuration.

For an OpenAI-compatible gateway, use the API base URL ending in `/v1`, choose
`OpenAI Images`, and add a model that actually supports the
`/images/generations` endpoint. A model name listed only in local Morrow config
does not prove that the gateway exposes or authorizes image generation.

Gateways that return generated images from ordinary chat models should use
`OpenAI Chat Completions`. The plugin accepts the common response shape where
`message.content` is `null` and generated data URLs appear in
`message.images[].image_url.url`.

## Compatibility

- Node.js `>=24.22.3`
- DSH/Morrow `>=1.0.8 <2.0.0`

The plugin does not modify Morrow core, Desktop, Web, or bundled profile source.
