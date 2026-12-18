import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { PasswordHasher } from '@nestjs/authentication';
import type { Model } from 'mongoose';
import type { PaginationQueryDto } from '../../common/dto/pagination-query.dto.js';
import { escapeRegex, isDuplicateKeyError } from '../../common/utils/mongo.js';
import type { CreateUserDto } from './dto/create-user.dto.js';
import type { UpdateUserDto } from './dto/update-user.dto.js';
import { User, type UserDocument } from './schemas/user.schema.js';
import type { AssignableUser, AuthUser, Paginated } from './users.types.js';

const EMAIL_TAKEN = 'Cet email est déjà utilisé';

@Injectable()
export class UsersService {
  // Nest injects these: the Mongoose model registered in UsersModule,
  // and the PasswordHasher (scrypt) provided by AuthenticationModule.
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<User>,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  /** Used on every authenticated request: a deactivated or deleted user gets null. */
  async findActiveById(id: string): Promise<AuthUser | null> {
    const user = await this.userModel.findOne({ _id: id, isActive: true });
    return user ? toAuthUser(user) : null;
  }

  async findByEmail(email: string): Promise<AuthUser | null> {
    const user = await this.userModel.findOne({ email: email.toLowerCase() });
    return user ? toAuthUser(user) : null;
  }

  /** The only method that reads the password hash. Used by sign-in. */
  async findCredentials(
    email: string,
  ): Promise<{ user: AuthUser; passwordHash: string } | null> {
    const user = await this.userModel
      .findOne({ email: email.toLowerCase() })
      .select('+passwordHash');
    return user ? { user: toAuthUser(user), passwordHash: user.passwordHash } : null;
  }

  /** Users by id, active or not (unknown ids are simply missing). Used to check case assignees. */
  async findByIds(ids: string[]): Promise<AuthUser[]> {
    if (ids.length === 0) return [];
    const users = await this.userModel.find({ _id: { $in: ids } });
    return users.map(toAuthUser);
  }

  /** Active users, by name, for the case assignee pickers. A small firm: no pagination. */
  async listAssignable(): Promise<AssignableUser[]> {
    const users = await this.userModel.find({ isActive: true }).sort({ name: 1 });
    return users.map((user) => ({ id: user._id.toString(), name: user.name, role: user.role }));
  }

  async updatePasswordHash(id: string, password: string): Promise<void> {
    const passwordHash = await this.passwordHasher.hash(password);
    await this.userModel.updateOne({ _id: id }, { passwordHash });
  }

  async list({ page, limit, q }: PaginationQueryDto): Promise<Paginated<AuthUser>> {
    const filter = q
      ? {
          $or: [
            { name: { $regex: escapeRegex(q), $options: 'i' } },
            { email: { $regex: escapeRegex(q), $options: 'i' } },
          ],
        }
      : {};
    const [users, total] = await Promise.all([
      this.userModel
        .find(filter)
        .sort({ isActive: -1, name: 1 })
        .skip((page - 1) * limit)
        .limit(limit),
      this.userModel.countDocuments(filter),
    ]);
    return { data: users.map(toAuthUser), total, page, limit };
  }

  async create(dto: CreateUserDto): Promise<AuthUser> {
    const passwordHash = await this.passwordHasher.hash(dto.password);
    try {
      const user = await this.userModel.create({
        name: dto.name,
        email: dto.email,
        role: dto.role,
        passwordHash,
      });
      return toAuthUser(user);
    } catch (error) {
      if (isDuplicateKeyError(error)) throw new ConflictException(EMAIL_TAKEN);
      throw error;
    }
  }

  /** `actor` is the admin making the change: they can't lock themselves out. */
  async update(actor: AuthUser, id: string, dto: UpdateUserDto): Promise<AuthUser> {
    if (actor.id === id) {
      if (dto.isActive === false) {
        throw new BadRequestException('Vous ne pouvez pas désactiver votre propre compte');
      }
      if (dto.role && dto.role !== 'ADMIN') {
        throw new BadRequestException(
          'Vous ne pouvez pas retirer votre propre rôle administrateur',
        );
      }
    }

    const { password, ...changes } = dto;
    const update: Partial<User> = { ...changes };
    if (password) update.passwordHash = await this.passwordHasher.hash(password);

    try {
      const user = await this.userModel.findByIdAndUpdate(id, update, {
        returnDocument: 'after',
        runValidators: true,
      });
      if (!user) throw new NotFoundException('Utilisateur introuvable');
      return toAuthUser(user);
    } catch (error) {
      if (isDuplicateKeyError(error)) throw new ConflictException(EMAIL_TAKEN);
      throw error;
    }
  }
}

function toAuthUser(user: UserDocument): AuthUser {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
  };
}
