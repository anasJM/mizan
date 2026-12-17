import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { User, UserSchema } from './schemas/user.schema.js';
import { UsersController } from './users.controller.js';
import { UserPolicy } from './users.policy.js';
import { UsersService } from './users.service.js';

@Module({
  // Registers the User model so services in this module can @InjectModel it.
  imports: [MongooseModule.forFeature([{ name: User.name, schema: UserSchema }])],
  controllers: [UsersController],
  providers: [UsersService, UserPolicy],
  // Other modules (auth, seed) that import UsersModule can inject UsersService.
  exports: [UsersService],
})
export class UsersModule {}
