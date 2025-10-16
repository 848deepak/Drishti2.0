/**
 * Authentication and Security Utilities
 * 
 * Handles JWT token generation, validation, and data encryption
 * for the emergency response platform.
 */

import jwt from 'jsonwebtoken';
import crypto from 'crypto';

// ===== TYPE DEFINITIONS =====

export interface JWTPayload {
  userId: string;
  role: 'admin' | 'police' | 'fire_station' | 'ngo' | 'user';
  organizationId?: string;
  permissions: string[];
  verified?: boolean;
  iat?: number;
  exp?: number;
}

export interface EncryptedData {
  encrypted: string;
  iv: string;
  tag: string;
}

// ===== JWT AUTHENTICATION =====

export class AuthService {
  private jwtSecret: string;
  private encryptionKey: string;

  constructor() {
    this.jwtSecret = process.env.JWT_SECRET || '';
    this.encryptionKey = process.env.ENCRYPTION_KEY || '';
    
    if (!this.jwtSecret || !this.encryptionKey) {
      throw new Error('JWT_SECRET and ENCRYPTION_KEY must be set in environment variables');
    }
  }

  /**
   * Generate JWT token for user authentication
   */
  generateToken(payload: Omit<JWTPayload, 'iat' | 'exp'>): string {
    const tokenPayload: JWTPayload = {
      ...payload,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + (24 * 60 * 60) // 24 hours
    };

    return jwt.sign(tokenPayload, this.jwtSecret, {
      algorithm: 'HS256',
      issuer: 'emergency-response-platform',
      audience: 'emergency-responders'
    });
  }

  /**
   * Verify and decode JWT token
   */
  verifyToken(token: string): JWTPayload | null {
    try {
      const decoded = jwt.verify(token, this.jwtSecret, {
        algorithms: ['HS256'],
        issuer: 'emergency-response-platform',
        audience: 'emergency-responders'
      }) as JWTPayload;

      return decoded;
    } catch (error) {
      console.error('JWT verification failed:', error);
      return null;
    }
  }

  /**
   * Extract token from Authorization header
   */
  extractTokenFromHeader(authHeader: string | null): string | null {
    if (!authHeader) return null;
    
    const parts = authHeader.split(' ');
    if (parts.length !== 2 || parts[0] !== 'Bearer') {
      return null;
    }
    
    return parts[1];
  }

  /**
   * Check if user has required permission
   */
  hasPermission(user: JWTPayload, permission: string): boolean {
    return user.permissions.includes(permission) || user.permissions.includes('admin');
  }

  /**
   * Check if user has required role
   */
  hasRole(user: JWTPayload, role: string): boolean {
    return user.role === role || user.role === 'admin';
  }
}

// ===== DATA ENCRYPTION =====

export class EncryptionService {
  private algorithm = 'aes-256-gcm';
  private key: Buffer;

  constructor() {
    const encryptionKey = process.env.ENCRYPTION_KEY || '';
    if (!encryptionKey) {
      throw new Error('ENCRYPTION_KEY must be set in environment variables');
    }
    this.key = Buffer.from(encryptionKey, 'hex');
  }

  /**
   * Encrypt sensitive data
   */
  encrypt(plaintext: string): EncryptedData {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipher('aes-256-cbc', this.key);

    let encrypted = cipher.update(plaintext, 'utf8', 'hex');
    encrypted += cipher.final('hex');

    return {
      encrypted,
      iv: iv.toString('hex'),
      tag: '' // Not used in CBC mode
    };
  }

  /**
   * Decrypt sensitive data
   */
  decrypt(encryptedData: EncryptedData): string {
    const decipher = crypto.createDecipher('aes-256-cbc', this.key);

    let decrypted = decipher.update(encryptedData.encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    return decrypted;
  }

  /**
   * Hash password for storage
   */
  hashPassword(password: string): string {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.pbkdf2Sync(password, salt, 10000, 64, 'sha512').toString('hex');
    return `${salt}:${hash}`;
  }

  /**
   * Verify password against hash
   */
  verifyPassword(password: string, hash: string): boolean {
    const [salt, hashPart] = hash.split(':');
    const verifyHash = crypto.pbkdf2Sync(password, salt, 10000, 64, 'sha512').toString('hex');
    return hashPart === verifyHash;
  }
}

// ===== MIDDLEWARE FUNCTIONS =====

/**
 * Express middleware for JWT authentication
 */
export function authenticateToken(req: any, res: any, next: any) {
  const authService = new AuthService();
  const token = authService.extractTokenFromHeader(req.headers.authorization);

  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }

  const user = authService.verifyToken(token);
  if (!user) {
    return res.status(403).json({ error: 'Invalid or expired token' });
  }

  req.user = user;
  next();
}

/**
 * Middleware to check user permissions
 */
export function requirePermission(permission: string) {
  return (req: any, res: any, next: any) => {
    const authService = new AuthService();
    
    if (!req.user || !authService.hasPermission(req.user, permission)) {
      return res.status(403).json({ error: `Permission '${permission}' required` });
    }
    
    next();
  };
}

/**
 * Middleware to check user role
 */
export function requireRole(role: string) {
  return (req: any, res: any, next: any) => {
    const authService = new AuthService();
    
    if (!req.user || !authService.hasRole(req.user, role)) {
      return res.status(403).json({ error: `Role '${role}' required` });
    }
    
    next();
  };
}

// ===== UTILITY FUNCTIONS =====

/**
 * Generate secure random string
 */
export function generateSecureRandom(length: number = 32): string {
  return crypto.randomBytes(length).toString('hex');
}

/**
 * Generate API key
 */
export function generateApiKey(): string {
  return `erp_${generateSecureRandom(16)}`;
}

/**
 * Validate API key format
 */
export function isValidApiKey(apiKey: string): boolean {
  return /^erp_[a-f0-9]{32}$/.test(apiKey);
}

// Export singleton instances
export const authService = new AuthService();
export const encryptionService = new EncryptionService();
