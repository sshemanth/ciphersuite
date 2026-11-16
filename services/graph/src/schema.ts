import {
  GRAPH_EDGE_ENDPOINTS, GRAPH_STATUSES, NODE_DEPARTMENTS,
  parseGraphUpsertParams, parseGraphLinkParams, parseGraphTraversalParams, parseGraphMutationParams,
  parseOpaqueId, type GraphNodeType, type GraphUpsertParams, type GraphLinkParams,
  type GraphTraversalParams, type GraphMutationParams,
} from '../../../packages/contracts/src/index.js';

export { GRAPH_STATUSES, NODE_DEPARTMENTS };
export const EDGE_ENDPOINTS = GRAPH_EDGE_ENDPOINTS;
export type NodeType = GraphNodeType;
export type EdgeType = keyof typeof EDGE_ENDPOINTS;
export interface NodeRef { type: NodeType; id: string }
export type UpsertNodeInput = GraphUpsertParams;
export type LinkInput = GraphLinkParams;
export type TraverseInput = GraphTraversalParams;
export type MutationInput = GraphMutationParams;
export class GraphInputError extends Error {}
function parsed<T>(parse:(value:unknown)=>T,value:unknown):T {
  try { return parse(value); } catch { throw new GraphInputError('Invalid graph parameters.'); }
}
export const graphId = (value:unknown) => parsed(parseOpaqueId,value);
export const upsertNodeInput = (value:unknown) => parsed(parseGraphUpsertParams,value);
export const linkInput = (value:unknown) => parsed(parseGraphLinkParams,value);
export const traversalInput = (value:unknown) => parsed(parseGraphTraversalParams,value);
export const mutationInput = (value:unknown) => parsed(parseGraphMutationParams,value);
