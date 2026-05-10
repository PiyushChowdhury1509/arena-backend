import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ActivityService } from '../activity/activity.service';
import { ActivityAction } from '../common/enums/activity.enum';
import { ProjectRole } from '../common/enums/role.enum';
import { ProjectMembersService } from '../project-members/project-members.service';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { Project, ProjectDocument } from './schemas/project.schema';

@Injectable()
export class ProjectsService {
  constructor(
    @InjectModel(Project.name) private projectModel: Model<ProjectDocument>,
    private readonly membersService: ProjectMembersService,
    private readonly activityService: ActivityService,
  ) {}

  async create(ownerId: string, dto: CreateProjectDto): Promise<ProjectDocument> {
    const project = await this.projectModel.create({
      ...dto,
      owner: new Types.ObjectId(ownerId),
    });

    await this.membersService.addMember(
      String(project._id),
      ownerId,
      ProjectRole.OWNER,
    );

    await this.activityService.log({
      actorId: ownerId,
      action: ActivityAction.PROJECT_CREATED,
      entityType: 'project',
      entityId: String(project._id),
      projectId: String(project._id),
      metadata: { name: project.name },
    });

    return project;
  }

  async findOne(projectId: string, userId: string): Promise<ProjectDocument> {
    await this.membersService.assertAccess(projectId, userId);
    const project = await this.projectModel
      .findById(projectId)
      .populate('owner', 'name email avatarUrl')
      .lean<ProjectDocument>()
      .exec();
    if (!project) throw new NotFoundException('Project not found');
    return project;
  }

  async listForUser(userId: string) {
    const memberships = await this.membersService.listProjectIdsForUser(userId);
    const ids = memberships.map((m) => m.project);
    if (ids.length === 0) return [];
    return this.projectModel
      .find({ _id: { $in: ids } })
      .sort({ updatedAt: -1 })
      .populate('owner', 'name email avatarUrl')
      .lean()
      .exec();
  }

  async update(
    projectId: string,
    userId: string,
    dto: UpdateProjectDto,
  ): Promise<ProjectDocument> {
    await this.membersService.assertAccess(projectId, userId, [
      ProjectRole.OWNER,
      ProjectRole.MANAGER,
    ]);
    const updated = await this.projectModel
      .findByIdAndUpdate(projectId, dto, { new: true, runValidators: true })
      .lean<ProjectDocument>()
      .exec();
    if (!updated) throw new NotFoundException('Project not found');

    await this.activityService.log({
      actorId: userId,
      action: ActivityAction.PROJECT_UPDATED,
      entityType: 'project',
      entityId: projectId,
      projectId,
      metadata: dto as Record<string, unknown>,
    });
    return updated;
  }

  async remove(projectId: string, userId: string): Promise<{ deleted: true }> {
    await this.membersService.assertAccess(projectId, userId, [ProjectRole.OWNER]);
    const project = await this.projectModel.findByIdAndDelete(projectId).exec();
    if (!project) throw new NotFoundException('Project not found');
    await this.membersService.deleteAllForProject(projectId);

    await this.activityService.log({
      actorId: userId,
      action: ActivityAction.PROJECT_DELETED,
      entityType: 'project',
      entityId: projectId,
      projectId,
    });
    return { deleted: true };
  }
}
