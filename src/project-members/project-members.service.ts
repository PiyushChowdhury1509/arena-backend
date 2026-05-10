import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ActivityService } from '../activity/activity.service';
import { ActivityAction, NotificationType } from '../common/enums/activity.enum';
import { ProjectRole, SystemRole } from '../common/enums/role.enum';
import { NotificationsService } from '../notifications/notifications.service';
import { User, UserDocument } from '../users/schemas/user.schema';
import {
  ProjectMember,
  ProjectMemberDocument,
} from './schemas/project-member.schema';

@Injectable()
export class ProjectMembersService {
  constructor(
    @InjectModel(ProjectMember.name)
    private memberModel: Model<ProjectMemberDocument>,
    @InjectModel(User.name) private userModel: Model<UserDocument>,
    private readonly activityService: ActivityService,
    private readonly notificationsService: NotificationsService,
  ) {}

  async addMember(
    projectId: string,
    userId: string,
    role: ProjectRole = ProjectRole.MEMBER,
    actorId?: string,
  ): Promise<ProjectMemberDocument> {
    const target = await this.userModel.findById(userId).lean<UserDocument>().exec();
    if (!target) {
      throw new NotFoundException('User not found');
    }

    const alreadyHere = await this.memberModel.exists({
      project: new Types.ObjectId(projectId),
      user: new Types.ObjectId(userId),
    });
    if (alreadyHere) {
      throw new ConflictException('User is already a member of this project');
    }

    if (target.role !== SystemRole.ADMIN && role !== ProjectRole.OWNER) {
      const otherMembership = await this.memberModel.exists({
        user: new Types.ObjectId(userId),
      });
      if (otherMembership) {
        throw new ConflictException(
          'Employees can only belong to one project at a time',
        );
      }
    }

    const member = await this.memberModel.create({
      project: new Types.ObjectId(projectId),
      user: new Types.ObjectId(userId),
      role,
    });

    if (actorId) {
      await Promise.all([
        this.activityService.log({
          actorId,
          action: ActivityAction.MEMBER_ADDED,
          entityType: 'project_member',
          entityId: String(member._id),
          projectId,
          metadata: { userId, role },
        }),
        this.notificationsService.notify({
          recipientId: userId,
          actorId,
          type: NotificationType.PROJECT_INVITE,
          message: `You were added to a project as ${role}`,
          projectId,
        }),
      ]);
    }
    return member;
  }

  async removeMember(
    projectId: string,
    userId: string,
    actorId: string,
  ): Promise<{ removed: true }> {
    const member = await this.memberModel
      .findOne({
        project: new Types.ObjectId(projectId),
        user: new Types.ObjectId(userId),
      })
      .exec();
    if (!member) throw new NotFoundException('Member not found');
    if (member.role === ProjectRole.OWNER) {
      throw new BadRequestException('Cannot remove the project owner');
    }
    await member.deleteOne();
    await this.activityService.log({
      actorId,
      action: ActivityAction.MEMBER_REMOVED,
      entityType: 'project_member',
      entityId: String(member._id),
      projectId,
      metadata: { userId },
    });
    return { removed: true };
  }

  async updateRole(
    projectId: string,
    userId: string,
    role: ProjectRole,
    actorId: string,
  ): Promise<ProjectMemberDocument> {
    if (role === ProjectRole.OWNER) {
      throw new BadRequestException(
        'Use the transfer-ownership flow to assign owner role',
      );
    }
    const member = await this.memberModel
      .findOneAndUpdate(
        {
          project: new Types.ObjectId(projectId),
          user: new Types.ObjectId(userId),
          role: { $ne: ProjectRole.OWNER },
        },
        { role },
        { new: true },
      )
      .lean<ProjectMemberDocument>()
      .exec();
    if (!member) throw new NotFoundException('Member not found or cannot be updated');
    await this.activityService.log({
      actorId,
      action: ActivityAction.MEMBER_ROLE_UPDATED,
      entityType: 'project_member',
      entityId: String(member._id),
      projectId,
      metadata: { userId, role },
    });
    return member;
  }

  listMembers(projectId: string) {
    return this.memberModel
      .find({ project: new Types.ObjectId(projectId) })
      .populate('user', 'name email avatarUrl')
      .lean()
      .exec();
  }

  listProjectIdsForUser(userId: string) {
    return this.memberModel
      .find({ user: new Types.ObjectId(userId) })
      .select('project role')
      .lean()
      .exec();
  }

  getMembership(projectId: string, userId: string) {
    return this.memberModel
      .findOne({
        project: new Types.ObjectId(projectId),
        user: new Types.ObjectId(userId),
      })
      .lean()
      .exec();
  }

  async assertAccess(
    projectId: string,
    userId: string,
    allowed: ProjectRole[] = [
      ProjectRole.OWNER,
      ProjectRole.MANAGER,
      ProjectRole.MEMBER,
      ProjectRole.VIEWER,
    ],
  ): Promise<ProjectMemberDocument> {
    const membership = await this.memberModel
      .findOne({
        project: new Types.ObjectId(projectId),
        user: new Types.ObjectId(userId),
      })
      .lean<ProjectMemberDocument>()
      .exec();
    if (!membership) {
      throw new ForbiddenException('You do not have access to this project');
    }
    if (!allowed.includes(membership.role)) {
      throw new ForbiddenException('Insufficient project role');
    }
    return membership;
  }

  async deleteAllForProject(projectId: string) {
    await this.memberModel
      .deleteMany({ project: new Types.ObjectId(projectId) })
      .exec();
  }

  async listAvailableForProject(projectId: string): Promise<UserDocument[]> {
    const projObj = new Types.ObjectId(projectId);

    const inThisProject = await this.memberModel
      .find({ project: projObj })
      .select('user')
      .lean<{ user: Types.ObjectId }[]>()
      .exec();
    const inThisProjectIds = new Set(inThisProject.map((m) => String(m.user)));

    const allMemberships = await this.memberModel
      .find({})
      .select('user')
      .lean<{ user: Types.ObjectId }[]>()
      .exec();
    const usersInAnyProject = new Set(allMemberships.map((m) => String(m.user)));

    const allUsers = await this.userModel
      .find({ isActive: true })
      .lean<UserDocument[]>()
      .exec();

    return allUsers.filter((u) => {
      const id = String(u._id);
      if (inThisProjectIds.has(id)) return false;
      if (u.role === SystemRole.ADMIN) return true;
      return !usersInAnyProject.has(id);
    });
  }

  async listAllEmployees(): Promise<UserDocument[]> {
    return this.userModel
      .find({ role: SystemRole.USER, isActive: true })
      .lean<UserDocument[]>()
      .exec();
  }
}
