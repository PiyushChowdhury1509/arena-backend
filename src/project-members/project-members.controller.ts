import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser, type JwtPayload } from '../common/decorators/current-user.decorator';
import { ProjectRole } from '../common/enums/role.enum';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';
import { AddMemberDto, UpdateMemberRoleDto } from './dto/add-member.dto';
import { ProjectMembersService } from './project-members.service';

@Controller('projects/:projectId/members')
@UseGuards(JwtAuthGuard)
export class ProjectMembersController {
  constructor(private readonly membersService: ProjectMembersService) {}

  @Get()
  async list(
    @CurrentUser() user: JwtPayload,
    @Param('projectId', ParseObjectIdPipe) projectId: string,
  ) {
    await this.membersService.assertAccess(projectId, user.sub);
    return this.membersService.listMembers(projectId);
  }

  @Get('available')
  async listAvailable(
    @CurrentUser() user: JwtPayload,
    @Param('projectId', ParseObjectIdPipe) projectId: string,
  ) {
    await this.membersService.assertAccess(projectId, user.sub, [
      ProjectRole.OWNER,
      ProjectRole.MANAGER,
    ]);
    return this.membersService.listAvailableForProject(projectId);
  }

  @Post()
  async add(
    @CurrentUser() user: JwtPayload,
    @Param('projectId', ParseObjectIdPipe) projectId: string,
    @Body() dto: AddMemberDto,
  ) {
    await this.membersService.assertAccess(projectId, user.sub, [
      ProjectRole.OWNER,
      ProjectRole.MANAGER,
    ]);
    return this.membersService.addMember(
      projectId,
      dto.userId,
      dto.role ?? ProjectRole.MEMBER,
      user.sub,
    );
  }

  @Patch(':userId')
  async updateRole(
    @CurrentUser() user: JwtPayload,
    @Param('projectId', ParseObjectIdPipe) projectId: string,
    @Param('userId', ParseObjectIdPipe) userId: string,
    @Body() dto: UpdateMemberRoleDto,
  ) {
    await this.membersService.assertAccess(projectId, user.sub, [
      ProjectRole.OWNER,
      ProjectRole.MANAGER,
    ]);
    return this.membersService.updateRole(projectId, userId, dto.role, user.sub);
  }

  @Delete(':userId')
  async remove(
    @CurrentUser() user: JwtPayload,
    @Param('projectId', ParseObjectIdPipe) projectId: string,
    @Param('userId', ParseObjectIdPipe) userId: string,
  ) {
    await this.membersService.assertAccess(projectId, user.sub, [
      ProjectRole.OWNER,
      ProjectRole.MANAGER,
    ]);
    return this.membersService.removeMember(projectId, userId, user.sub);
  }
}
