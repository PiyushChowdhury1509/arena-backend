import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ActivityService } from '../activity/activity.service';
import { ActivityAction } from '../common/enums/activity.enum';
import { UsersService } from '../users/users.service';
import { LoginDto } from './dto/login.dto';
import { SignupDto } from './dto/signup.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly activityService: ActivityService,
  ) {}

  async signup(dto: SignupDto) {
    const user = await this.usersService.create(dto);
    await this.activityService.log({
      actorId: String(user._id),
      action: ActivityAction.USER_REGISTERED,
      entityType: 'user',
      entityId: String(user._id),
    });
    return this.issueToken(user);
  }

  async login(dto: LoginDto) {
    const user = await this.usersService.findByEmailWithPassword(dto.email);
    if (!user) throw new UnauthorizedException('Invalid credentials');
    const ok = await this.usersService.validatePassword(dto.password, user.password);
    if (!ok) throw new UnauthorizedException('Invalid credentials');
    if (!user.isActive) throw new UnauthorizedException('Account disabled');
    return this.issueToken(user);
  }

  private issueToken(user: { _id: unknown; email: string; role: string; name: string }) {
    const payload = {
      sub: String(user._id),
      email: user.email,
      role: user.role,
    };
    const accessToken = this.jwtService.sign(payload);
    return {
      accessToken,
      user: {
        id: String(user._id),
        email: user.email,
        name: user.name,
        role: user.role,
      },
    };
  }
}
