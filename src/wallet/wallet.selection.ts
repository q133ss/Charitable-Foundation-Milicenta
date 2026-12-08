import {
  FieldNode,
  getDirectiveValues,
  GraphQLIncludeDirective,
  GraphQLResolveInfo,
  GraphQLSkipDirective,
  Kind,
  SelectionSetNode,
} from 'graphql';

export interface WalletSelection {
  accounts?: {
    balance: boolean;
    available: boolean;
    transactions: boolean;
  };
  monthlyStats: boolean;
}

export function getWalletSelection(info: GraphQLResolveInfo): WalletSelection {
  const userFields = collectFields(info, info.fieldNodes);
  const accounts = userFields.get('accounts');
  const selection: WalletSelection = {
    monthlyStats: userFields.has('monthlyStats'),
  };

  if (accounts) {
    const accountFields = collectFields(info, accounts);
    selection.accounts = {
      balance: accountFields.has('balance'),
      available: accountFields.has('available'),
      transactions: accountFields.has('transactions'),
    };
  }

  return selection;
}

function collectFields(
  info: GraphQLResolveInfo,
  nodes: readonly FieldNode[],
): Map<string, FieldNode[]> {
  const fields = new Map<string, FieldNode[]>();
  const visited = new Set<string>();

  function visit(set: SelectionSetNode | undefined): void {
    for (const selection of set?.selections ?? []) {
      const skip = getDirectiveValues(
        GraphQLSkipDirective,
        selection,
        info.variableValues,
      );
      const include = getDirectiveValues(
        GraphQLIncludeDirective,
        selection,
        info.variableValues,
      );
      if (skip?.if === true || include?.if === false) {
        continue;
      }

      switch (selection.kind) {
        case Kind.FIELD: {
          const name = selection.name.value;
          const existing = fields.get(name);
          if (existing) {
            existing.push(selection);
          } else {
            fields.set(name, [selection]);
          }
          break;
        }
        case Kind.INLINE_FRAGMENT:
          visit(selection.selectionSet);
          break;
        case Kind.FRAGMENT_SPREAD: {
          const name = selection.name.value;
          if (!visited.has(name)) {
            visited.add(name);
            visit(info.fragments[name].selectionSet);
          }
          break;
        }
      }
    }
  }

  for (const node of nodes) {
    visit(node.selectionSet);
  }
  return fields;
}
