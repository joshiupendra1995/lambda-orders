import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  PutCommand,
  GetCommand,
  QueryCommand,
} from "@aws-sdk/lib-dynamodb";

// Initialize outside the handler so warm invocations reuse the connection
const ddbClient = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(ddbClient, {
  marshallOptions: { removeUndefinedValues: true },
});

const TABLE_NAME = process.env.TABLE_NAME ?? "Orders";

export interface OrderItem {
  customerId: string;
  orderId: string;
  total: number;
  status: "CREATED" | "PAID";
}

type LambdaEvent =
  | { action: "create"; item: OrderItem }
  | { action: "get"; customerId: string; orderId: string }
  | { action: "listByCustomer"; customerId: string };

export const handler = async (event: LambdaEvent) => {
  switch (event.action) {
    case "create": {
      await docClient.send(
        new PutCommand({
          TableName: TABLE_NAME,
          Item: event.item,
          // Prevent accidentally overwriting an existing order
          ConditionExpression:
            "attribute_not_exists(customerId) AND attribute_not_exists(orderId)",
        })
      );
      return { statusCode: 201, created: event.item };
    }

    case "get": {
      const res = await docClient.send(
        new GetCommand({
          TableName: TABLE_NAME,
          Key: {
            customerId: event.customerId,
            orderId: event.orderId,
          },
        })
      );
      return { statusCode: res.Item ? 200 : 404, item: res.Item ?? null };
    }

    case "listByCustomer": {
      const res = await docClient.send(
        new QueryCommand({
          TableName: TABLE_NAME,
          KeyConditionExpression: "customerId = :cid",
          ExpressionAttributeValues: {
            ":cid": event.customerId,
          },
        })
      );
      return { statusCode: 200, items: res.Items ?? [] };
    }
  }
};
