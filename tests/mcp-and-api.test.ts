import { describe, expect, it } from 'vitest';
import { MCP_TOOLS_MANIFEST, handleApiRequest, handleMcpRequest } from '../functions/_lib/router';

async function callMcp(method: string, params?: any, headers: Record<string, string> = {}, secretEnv = '') {
  const req = new Request('http://localhost:5173/mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
  });
  const res = await handleMcpRequest(req, { env: secretEnv ? { MCP_SECRET: secretEnv } : {} });
  return { status: res.status, json: await res.json() };
}

describe('uSpeak MCP Server & REST API', () => {
  it('exposes all 13 MCP tools via tools/list', async () => {
    const init = await callMcp('initialize');
    expect(init.status).toBe(200);
    expect(init.json.result.serverInfo.name).toBe('uspeak-mcp');

    const list = await callMcp('tools/list');
    expect(list.status).toBe(200);
    expect(list.json.result.tools).toHaveLength(13);
    expect(MCP_TOOLS_MANIFEST.map((t) => t.name)).toContain('get_saved_vocabulary');
    expect(MCP_TOOLS_MANIFEST.map((t) => t.name)).toContain('upload_media');
    expect(MCP_TOOLS_MANIFEST.map((t) => t.name)).toContain('upsert_topic');
    expect(MCP_TOOLS_MANIFEST.map((t) => t.name)).toContain('delete_topic');
  });

  it('creates, reads, updates, and deletes a lesson via MCP', async () => {
    const specRes = await callMcp('tools/call', { name: 'get_lesson_spec', arguments: {} });
    const spec = JSON.parse(specRes.json.result.content[0].text);
    expect(spec.appName).toBe('uSpeak');

    const testLesson = {
      id: 'mcp-test-lesson-01',
      title: 'MCP Test Lesson',
      topic: 'tech',
      sentences: [
        {
          id: 's1',
          en: 'Agents save structured data cleanly.',
          vi: 'Agent lưu dữ liệu có cấu trúc thật gọn gàng.',
          media: null,
          tokens: [{ text: 'structured data', meaning: 'dữ liệu có cấu trúc', ipa: '/ˈstrʌk.tʃərd ˈdeɪ.tə/' }]
        }
      ]
    };

    const createRes = await callMcp('tools/call', {
      name: 'create_lesson',
      arguments: { lesson: testLesson }
    });
    const created = JSON.parse(createRes.json.result.content[0].text);
    expect(created.ok).toBe(true);

    const getRes = await callMcp('tools/call', {
      name: 'get_lesson',
      arguments: { id: 'mcp-test-lesson-01' }
    });
    const fetched = JSON.parse(getRes.json.result.content[0].text);
    expect(fetched.lesson.title).toBe('MCP Test Lesson');

    const updateRes = await callMcp('tools/call', {
      name: 'update_lesson',
      arguments: { id: 'mcp-test-lesson-01', lesson: { ...testLesson, title: 'MCP Updated Title' } }
    });
    const updated = JSON.parse(updateRes.json.result.content[0].text);
    expect(updated.ok).toBe(true);
    expect(updated.lesson.version).toBe(2);

    const delRes = await callMcp('tools/call', {
      name: 'delete_lesson',
      arguments: { id: 'mcp-test-lesson-01' }
    });
    const deleted = JSON.parse(delRes.json.result.content[0].text);
    expect(deleted.ok).toBe(true);
  });

  it('supports media upload/fetch and study-state sync for get_saved_vocabulary', async () => {
    const uploadRes = await callMcp('tools/call', {
      name: 'upload_media',
      arguments: {
        id: 'test-circle-svg',
        mimeType: 'image/svg+xml',
        svg: '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="8"/></svg>'
      }
    });
    const uploaded = JSON.parse(uploadRes.json.result.content[0].text);
    expect(uploaded.ok).toBe(true);
    expect(uploaded.url).toBe('/api/media/test-circle-svg');

    const mediaHttp = await handleApiRequest(new Request('http://localhost:5173/api/media/test-circle-svg'));
    expect(mediaHttp.status).toBe(200);
    expect(mediaHttp.headers.get('content-type')).toContain('image/svg+xml');

    const statePut = await handleApiRequest(
      new Request('http://localhost:5173/api/study-state', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          savedLessonIds: ['lesson-01-building-myself'],
          vocab: [
            {
              id: 'v1',
              lessonId: 'lesson-01-building-myself',
              text: 'focused on',
              meaning: 'tập trung vào',
              mastered: false,
              savedAt: '2026-12-13T00:00:00.000Z',
              reviewCount: 0
            }
          ],
          notesByLesson: {}
        })
      })
    );
    expect(statePut.status).toBe(200);

    const vocabRes = await callMcp('tools/call', {
      name: 'get_saved_vocabulary',
      arguments: { onlyUnmastered: true, onlyDue: true }
    });
    const vocabData = JSON.parse(vocabRes.json.result.content[0].text);
    expect(vocabData.count).toBe(1);
    expect(vocabData.dueCount).toBe(1);
    expect(vocabData.vocab[0].text).toBe('focused on');
  });

  it('enforces MCP_SECRET when configured and allows open access when unset', async () => {
    const blocked = await callMcp('tools/list', {}, {}, 'top-secret');
    expect(blocked.status).toBe(401);

    const allowed = await callMcp('tools/list', {}, { 'x-mcp-secret': 'top-secret' }, 'top-secret');
    expect(allowed.status).toBe(200);
  });

  it('supports topic CRUD via REST API and MCP with lesson reassignment on delete', async () => {
    const createTopic = await handleApiRequest(
      new Request('http://localhost:5173/api/topics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Podcast Club', emoji: '🎧', description: 'Daily podcasts' })
      })
    );
    expect(createTopic.status).toBe(201);
    const createdTopicJson = await createTopic.json();
    expect(createdTopicJson.topic.slug).toBe('podcast-club');

    const createLesson = await callMcp('tools/call', {
      name: 'create_lesson',
      arguments: {
        lesson: {
          id: 'topic-reassign-test-01',
          title: 'Topic Reassign Lesson',
          topic: 'podcast-club',
          sentences: [{ id: 's1', en: 'Hello podcast.', vi: 'Xin chào podcast.', media: null }]
        }
      }
    });
    expect(JSON.parse(createLesson.json.result.content[0].text).ok).toBe(true);

    const delCore = await handleApiRequest(
      new Request('http://localhost:5173/api/topics/ted', { method: 'DELETE' })
    );
    expect(delCore.status).toBe(400);

    const delCustom = await handleApiRequest(
      new Request('http://localhost:5173/api/topics/podcast-club?reassignTo=daily', {
        method: 'DELETE'
      })
    );
    expect(delCustom.status).toBe(200);
    const delCustomJson = await delCustom.json();
    expect(delCustomJson.ok).toBe(true);
    expect(delCustomJson.reassignedCount).toBe(1);
    expect(delCustomJson.reassignedTo).toBe('daily');

    const fetchedLesson = await callMcp('tools/call', {
      name: 'get_lesson',
      arguments: { id: 'topic-reassign-test-01' }
    });
    expect(JSON.parse(fetchedLesson.json.result.content[0].text).lesson.topic).toBe('daily');

    await callMcp('tools/call', {
      name: 'delete_lesson',
      arguments: { id: 'topic-reassign-test-01' }
    });
  });

  it('returns HTTP 400 JSON-RPC -32700 Parse error for malformed JSON', async () => {
    const req = new Request('http://localhost:5173/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{bad'
    });
    const res = await handleMcpRequest(req);
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error?.code).toBe(-32700);
  });

  it('handles MCP notifications, missing tool name, invalid REST JSON, and invalid base64 media', async () => {
    const notifRes = await handleMcpRequest(
      new Request('http://localhost:5173/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/cancelled' })
      })
    );
    expect(notifRes.status).toBe(204);

    const missingTool = await callMcp('tools/call', { arguments: {} });
    expect(missingTool.status).toBe(400);
    expect(missingTool.json.error?.code).toBe(-32602);

    const badApi = await handleApiRequest(
      new Request('http://localhost:5173/api/lessons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{invalid'
      })
    );
    expect(badApi.status).toBe(400);

    const badMedia = await callMcp('tools/call', {
      name: 'upload_media',
      arguments: { id: 'bad-b64', mimeType: 'image/png', dataBase64: '!!!not-base64!!!' }
    });
    expect(badMedia.json.result.isError).toBe(true);
  });

  it('supports Streamable HTTP GET SSE 405, DELETE 204, protocolVersion negotiation, and JSON-RPC batch', async () => {
    const sseGet = await handleMcpRequest(
      new Request('http://localhost:5173/mcp', {
        method: 'GET',
        headers: { Accept: 'text/event-stream' }
      })
    );
    expect(sseGet.status).toBe(405);

    const delRes = await handleMcpRequest(new Request('http://localhost:5173/mcp', { method: 'DELETE' }));
    expect(delRes.status).toBe(204);

    const initNew = await callMcp('initialize', { protocolVersion: '2025-03-26' });
    expect(initNew.json.result.protocolVersion).toBe('2025-03-26');

    const batchRes = await handleMcpRequest(
      new Request('http://localhost:5173/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify([
          { jsonrpc: '2.0', id: 1, method: 'ping' },
          { jsonrpc: '2.0', method: 'notifications/initialized' },
          { jsonrpc: '2.0', id: 2, method: 'tools/list' }
        ])
      })
    );
    expect(batchRes.status).toBe(200);
    const batchJson = await batchRes.json();
    expect(Array.isArray(batchJson)).toBe(true);
    expect(batchJson).toHaveLength(2);
    expect(batchJson[1].result.tools).toHaveLength(13);
  });

  it('rejects non-image MIME types and unsafe SVGs on /api/media and sets nosniff + sandbox CSP headers', async () => {
    const htmlUpload = await handleApiRequest(
      new Request('http://localhost:5173/api/media', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: 'redteam-html-mime',
          mimeType: 'text/html',
          dataBase64: 'PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg=='
        })
      })
    );
    expect(htmlUpload.status).toBe(400);
    const htmlJson = await htmlUpload.json();
    expect(htmlJson.error).toBe('UNSUPPORTED_MIME');

    const unsafeSvgUpload = await handleApiRequest(
      new Request('http://localhost:5173/api/media', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: 'redteam-unsafe-svg',
          mimeType: 'image/svg+xml',
          svg: '<svg/onload=alert(1)><rect width="10" height="10"/></svg>'
        })
      })
    );
    expect(unsafeSvgUpload.status).toBe(400);
    const unsafeJson = await unsafeSvgUpload.json();
    expect(unsafeJson.error).toBe('UNSAFE_SVG');

    const pngUpload = await handleApiRequest(
      new Request('http://localhost:5173/api/media', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: 'redteam-valid-png',
          mimeType: 'image/png',
          dataBase64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
        })
      })
    );
    expect(pngUpload.status).toBe(201);

    const pngGet = await handleApiRequest(new Request('http://localhost:5173/api/media/redteam-valid-png'));
    expect(pngGet.status).toBe(200);
    expect(pngGet.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(pngGet.headers.get('Content-Security-Policy')).toContain('sandbox');
  });

  it('serializes concurrent lesson creates and deletes without lost updates', async () => {
    const creates = Array.from({ length: 20 }, (_, i) =>
      handleApiRequest(
        new Request('http://localhost:5173/api/lessons', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lesson: {
              id: `redteam-conc-${i}`,
              title: `Concurrent ${i}`,
              topic: 'tech',
              sentences: [{ id: 's1', en: 'Hello world.', vi: 'Xin chào.' }]
            }
          })
        })
      )
    );
    const createResults = await Promise.all(creates);
    expect(createResults.every((r) => r.status === 201)).toBe(true);

    const deletes = Array.from({ length: 10 }, (_, i) =>
      handleApiRequest(
        new Request(`http://localhost:5173/api/lessons/redteam-conc-${i}`, {
          method: 'DELETE'
        })
      )
    );
    const delResults = await Promise.all(deletes);
    expect(delResults.every((r) => r.status === 200)).toBe(true);

    const listRes = await handleApiRequest(new Request('http://localhost:5173/api/lessons'));
    const listJson = await listRes.json();
    const ids = new Set(listJson.lessons.map((l: any) => l.id));
    for (let i = 0; i < 10; i++) expect(ids.has(`redteam-conc-${i}`)).toBe(false);
    for (let i = 10; i < 20; i++) expect(ids.has(`redteam-conc-${i}`)).toBe(true);

    // Clean up remaining 10
    await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        handleApiRequest(
          new Request(`http://localhost:5173/api/lessons/redteam-conc-${i + 10}`, { method: 'DELETE' })
        )
      )
    );
  });

  it('exposes deletedLessonIds on GET /api/lessons?full=1 and returns 409 on stale PUT /api/study-state', async () => {
    await handleApiRequest(
      new Request('http://localhost:5173/api/lessons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lesson: {
            id: 'redteam-tombstone-test',
            title: 'Tombstone Test',
            topic: 'tech',
            sentences: [{ id: 's1', en: 'Test.', vi: 'Thử.' }]
          }
        })
      })
    );
    await handleApiRequest(
      new Request('http://localhost:5173/api/lessons/redteam-tombstone-test', { method: 'DELETE' })
    );
    const fullRes = await handleApiRequest(new Request('http://localhost:5173/api/lessons?full=1'));
    const fullJson = await fullRes.json();
    expect(Array.isArray(fullJson.deletedLessonIds)).toBe(true);
    expect(fullJson.deletedLessonIds).toContain('redteam-tombstone-test');

    const newerTs = new Date(Date.now() + 60_000).toISOString();
    const putNewer = await handleApiRequest(
      new Request('http://localhost:5173/api/study-state', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          state: { savedLessonIds: ['s-new'], vocab: [], notesByLesson: {}, updatedAt: newerTs }
        })
      })
    );
    expect(putNewer.status).toBe(200);

    const putStale = await handleApiRequest(
      new Request('http://localhost:5173/api/study-state', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          state: { savedLessonIds: ['s-old'], vocab: [], notesByLesson: {}, updatedAt: '2020-01-01T00:00:00.000Z' }
        })
      })
    );
    expect(putStale.status).toBe(409);
    const staleJson = await putStale.json();
    expect(staleJson.error).toBe('STALE_STATE');
    expect(staleJson.state.savedLessonIds).toEqual(['s-new']);
  });
});
