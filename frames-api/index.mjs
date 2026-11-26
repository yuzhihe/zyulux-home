import { createHash } from 'node:crypto';
import { DeleteItemCommand, DynamoDBClient, GetItemCommand, PutItemCommand, QueryCommand, UpdateItemCommand } from '@aws-sdk/client-dynamodb';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { GetSecretValueCommand, SecretsManagerClient } from '@aws-sdk/client-secrets-manager';
import { createHandler } from './handler.mjs';

const s3 = new S3Client();
const db = new DynamoDBClient();
const secrets = new SecretsManagerClient();
const { PHOTO_BUCKET: Bucket, FRAMES_TABLE: TableName, STUDIO_SECRET: SecretId } = process.env;
const string = S => ({ S });
const number = value => ({ N: String(value) });
const key = (pk, sk) => ({ pk: string(pk), sk: string(sk) });
const photoKey = (id, size) => `frames/${id}/${size}.webp`;
let cachedSecret;

const store = {
  async getSecret() {
    if (cachedSecret && Date.now() < cachedSecret.expires) return cachedSecret.value;
    const { SecretString } = await secrets.send(new GetSecretValueCommand({ SecretId }));
    const secret = JSON.parse(SecretString);
    const value = {
      salt: Buffer.from(secret.salt, 'base64url'),
      passwordHash: Buffer.from(secret.passwordHash, 'base64url'),
      sessionKey: Buffer.from(secret.sessionKey, 'base64url')
    };
    if (value.salt.length !== 16 || value.passwordHash.length !== 64 || value.sessionKey.length !== 32) {
      throw new Error('Invalid Studio secret configuration');
    }
    cachedSecret = { value, expires: Date.now() + 60_000 };
    return value;
  },

  async countAttempt(ip, now) {
    const window = 15 * 60;
    const bucket = Math.floor(now / 1000 / window);
    const source = createHash('sha256').update(ip).digest('hex');
    try {
      await db.send(new UpdateItemCommand({
        TableName,
        Key: key('attempts', `${source}#${bucket}`),
        UpdateExpression: 'SET expires = :expires ADD attempts :one',
        ConditionExpression: 'attribute_not_exists(attempts) OR attempts < :limit',
        ExpressionAttributeValues: { ':expires': number((bucket + 2) * window), ':one': number(1), ':limit': number(8) }
      }));
      return true;
    } catch (error) {
      if (error.name === 'ConditionalCheckFailedException') return false;
      throw error;
    }
  },

  async listFrames(before) {
    const result = await db.send(new QueryCommand({
      TableName,
      KeyConditionExpression: 'pk = :frames',
      ExpressionAttributeValues: { ':frames': string('frames') },
      ScanIndexForward: false,
      ConsistentRead: true,
      ExclusiveStartKey: before ? key('frames', before) : undefined,
      Limit: 24
    }));
    return {
      frames: (result.Items ?? []).map(item => ({
        id: item.sk.S,
        title: item.title.S,
        location: item.location.S,
        alt: item.alt.S,
        width: Number(item.width.N),
        height: Number(item.height.N)
      })),
      next: result.LastEvaluatedKey?.sk.S ?? null
    };
  },

  async putFrame(frame) {
    await db.send(new PutItemCommand({
      TableName,
      Item: {
        ...key('frames', frame.id),
        title: string(frame.title),
        location: string(frame.location),
        alt: string(frame.alt),
        width: number(frame.width),
        height: number(frame.height)
      }
    }));
  },

  async hasFrame(id) {
    const { Item } = await db.send(new GetItemCommand({
      TableName,
      Key: key('frames', id),
      ConsistentRead: true,
      ProjectionExpression: 'pk'
    }));
    return Boolean(Item);
  },

  async updateFrame(id, { title, location, alt }) {
    try {
      const { Attributes } = await db.send(new UpdateItemCommand({
        TableName,
        Key: key('frames', id),
        UpdateExpression: 'SET title = :title, #loc = :location, alt = :alt',
        ConditionExpression: 'attribute_exists(pk)',
        ExpressionAttributeNames: { '#loc': 'location' },
        ExpressionAttributeValues: {
          ':title': string(title),
          ':location': string(location),
          ':alt': string(alt)
        },
        ReturnValues: 'ALL_NEW'
      }));
      if (!Attributes) return null;
      return {
        id: Attributes.sk.S,
        title: Attributes.title.S,
        location: Attributes.location.S,
        alt: Attributes.alt.S,
        width: Number(Attributes.width.N),
        height: Number(Attributes.height.N)
      };
    } catch (error) {
      if (error.name === 'ConditionalCheckFailedException') return null;
      throw error;
    }
  },

  async deleteFrame(id) {
    try {
      await db.send(new DeleteItemCommand({
        TableName,
        Key: key('frames', id),
        ConditionExpression: 'attribute_exists(pk)'
      }));
      return true;
    } catch (error) {
      if (error.name === 'ConditionalCheckFailedException') return false;
      throw error;
    }
  },

  async getCopy() {
    const { Item } = await db.send(new GetItemCommand({
      TableName,
      Key: key('config', 'copy'),
      ConsistentRead: true
    }));
    if (!Item?.text?.S || !Item?.trigger?.S) return null;
    return { text: Item.text.S, trigger: Item.trigger.S };
  },

  async putCopy({ text, trigger }) {
    await db.send(new PutItemCommand({
      TableName,
      Item: {
        ...key('config', 'copy'),
        text: string(text),
        trigger: string(trigger)
      }
    }));
  },

  async putImage(id, size, bytes) {
    await s3.send(new PutObjectCommand({ Bucket, Key: photoKey(id, size), Body: bytes, ContentType: 'image/webp' }));
  },

  async deleteImage(id, size) {
    await s3.send(new DeleteObjectCommand({ Bucket, Key: photoKey(id, size) }));
  },

  async readImage(id, size) {
    try {
      const { Body } = await s3.send(new GetObjectCommand({ Bucket, Key: photoKey(id, size) }));
      return Buffer.from(await Body.transformToByteArray());
    } catch (error) {
      // A missing key may be reported as AccessDenied without ListBucket permission.
      if (error.name === 'NoSuchKey' || error.name === 'AccessDenied') return null;
      throw error;
    }
  }
};

export const handler = createHandler(store);
