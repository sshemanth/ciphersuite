import type { Principal } from '../../../packages/contracts/src/index';
import { assertEntitled } from '../../../packages/contracts/src/index';
import { firstRow, type GraphTransport } from './transport';
import { NODE_DEPARTMENTS, type MutationInput, GraphInputError, linkInput, mutationInput, traversalInput, upsertNodeInput } from './schema';

export class GraphConflictError extends Error {}
export class GraphToolService {
  constructor(private readonly transport: GraphTransport) {}
  async execute(principal: Principal, method: string, raw: unknown): Promise<unknown> {
    switch (method) {
      case 'graph.upsertNode': {
        const node = upsertNodeInput(raw);
        assertEntitled(principal, NODE_DEPARTMENTS[node.type], 'manager');
        // Label is selected exclusively from the closed schema, never user Cypher.
        const query = `MERGE (node:${node.type} {tenantId: $tenantId, id: $id})
          ON CREATE SET node.status = $status
          RETURN node.id AS id, labels(node)[0] AS type, node.status AS status`;
        const result = await this.transport.commit([{ statement: query, parameters: { tenantId: principal.tenantId, id: node.id, status: node.status ?? 'Open' } }]);
        return firstRow(result[0]);
      }
      case 'graph.linkNodes': {
        const edge = linkInput(raw);
        assertEntitled(principal, NODE_DEPARTMENTS[edge.from.type], 'manager');
        assertEntitled(principal, NODE_DEPARTMENTS[edge.to.type], 'manager');
        const query = `MATCH (source:${edge.from.type} {tenantId: $tenantId, id: $fromId})
          MATCH (target:${edge.to.type} {tenantId: $tenantId, id: $toId})
          MERGE (source)-[edge:${edge.type} {tenantId: $tenantId}]->(target)
          RETURN source.id AS fromId, target.id AS toId, type(edge) AS type`;
        const result = await this.transport.commit([{ statement: query, parameters: { tenantId: principal.tenantId, fromId: edge.from.id, toId: edge.to.id } }]);
        const row = firstRow(result[0]);
        if (!row) throw new GraphConflictError('Both graph relationship endpoints must exist in your tenant.');
        return row;
      }
      case 'graph.findInfluencedAccountsSharingSupplier': {
        const input = traversalInput(raw);
        assertEntitled(principal, 'sales'); assertEntitled(principal, 'inventory');
        const result = await this.transport.commit([{ statement: `MATCH (contact:Contact {tenantId: $tenantId, id: $contactId})
          -[influence:INFLUENCES {tenantId: $tenantId}]->(influenced:Account {tenantId: $tenantId})
          -[purchase:BUYS_FROM {tenantId: $tenantId}]->(supplier:Supplier {tenantId: $tenantId})
          <-[shared:BUYS_FROM {tenantId: $tenantId}]-(account:Account {tenantId: $tenantId})
          WHERE account.id <> influenced.id
          RETURN DISTINCT account.id AS accountId, supplier.id AS supplierId, influenced.id AS influencedAccountId
          ORDER BY accountId, supplierId LIMIT $limit`, parameters: { tenantId: principal.tenantId, contactId: input.contactId, limit: input.limit } }]);
        return result[0].data.map(row => Object.fromEntries(result[0].columns.map((key, index) => [key, row.row[index]])));
      }
      case 'graph.closeDeal': {
        assertEntitled(principal, 'sales', 'manager');
        return this.closeDeal(principal.tenantId, principal.subject, mutationInput(raw));
      }
      case 'graph.restoreDeal': {
        assertEntitled(principal, 'sales', 'manager');
        return this.restoreDeal(principal.tenantId, principal.subject, mutationInput(raw));
      }
      default: throw new GraphInputError('Unknown graph tool.');
    }
  }

  /** Mutation ownership is durable: a retried activity never loses the original stage. */
  private async closeDeal(tenantId: string, actorId: string, input: MutationInput) {
    const result = await this.transport.commit([{ statement: `MATCH (deal:Deal {tenantId: $tenantId, id: $dealId})
      SET deal._writeLock = true
      REMOVE deal._writeLock
      WITH deal
      OPTIONAL MATCH (existing:GraphMutation {tenantId: $tenantId, requestId: $requestId})
      WITH deal, existing
      WHERE (existing IS NOT NULL AND existing.dealId = deal.id AND existing.actorId = $actorId AND existing.state = 'applied' AND deal.closeRequestId = $requestId AND deal.status = 'Won')
        OR (existing IS NULL AND coalesce(deal.status, 'Open') IN ['Open', 'Lead', 'Qualified', 'Proposal', 'Negotiation'])
      MERGE (mutation:GraphMutation {tenantId: $tenantId, requestId: $requestId})
      ON CREATE SET mutation.dealId = deal.id, mutation.originalStage = coalesce(deal.status, 'Open'), mutation.state = 'applied', mutation.actorId = $actorId
      WITH deal, mutation
      WHERE mutation.dealId = deal.id AND mutation.actorId = $actorId AND mutation.state = 'applied'
      SET deal.status = 'Won', deal.closeRequestId = $requestId
      REMOVE deal._writeLock
      RETURN deal.id AS dealId, mutation.requestId AS requestId, mutation.originalStage AS originalStage, deal.status AS status`,
      parameters: { tenantId, actorId, ...input } }]);
    const row = firstRow(result[0]);
    if (!row) throw new GraphConflictError('Deal is missing, already closed, or owned by a different close request.');
    return row;
  }

  /** A durable tombstone rejects delayed forward attempts; rollback cannot overwrite newer state. */
  private async restoreDeal(tenantId: string, actorId: string, input: MutationInput) {
    const result = await this.transport.commit([{ statement: `MERGE (mutation:GraphMutation {tenantId: $tenantId, requestId: $requestId})
      ON CREATE SET mutation.dealId = $dealId, mutation.state = 'compensated', mutation.actorId = $actorId
      SET mutation._writeLock = true
      REMOVE mutation._writeLock
      WITH mutation
      OPTIONAL MATCH (deal:Deal {tenantId: $tenantId, id: $dealId})
      WITH mutation, deal
      WHERE mutation.dealId = $dealId AND mutation.actorId = $actorId AND
        (mutation.state = 'compensated' OR (mutation.state = 'applied' AND deal.closeRequestId = $requestId AND deal.status = 'Won'))
      FOREACH (_ IN CASE WHEN mutation.state = 'applied' THEN [1] ELSE [] END |
        SET deal.status = mutation.originalStage, mutation.state = 'compensated'
        REMOVE deal.closeRequestId)
      RETURN $dealId AS dealId, $requestId AS requestId, true AS compensated`, parameters: { tenantId, actorId, ...input } }]);
    const row = firstRow(result[0]);
    if (!row) throw new GraphConflictError('A newer graph mutation owns this deal; automatic rollback was refused.');
    return row;
  }
}
