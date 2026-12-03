// @ts-check
/** Standalone Sites Worker. Not imported or mounted by the game. */
import { handleSaveApi } from './save-api.js';

export default {
  /**
   * @param {Request} request
   * @param {Record<string, any>} env
   * @returns {Promise<Response>}
   */
  async fetch(request, env) {
    const response = await handleSaveApi(request, env);
    return response ?? new Response('Not found', { status: 404 });
  },
};
