import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

type TaskFilter = Record<string, unknown>;
import { ActivityService } from '../activity/activity.service';
import { PaginatedResult } from '../common/dto/pagination.dto';
import { ActivityAction, NotificationType } from '../common/enums/activity.enum';
import { ProjectRole } from '../common/enums/role.enum';
import { TaskStatus } from '../common/enums/task.enum';
import { NotificationsService } from '../notifications/notifications.service';
import { ProjectMembersService } from '../project-members/project-members.service';
import { AssignTaskDto } from './dto/assign-task.dto';
import { ChangeStatusDto } from './dto/change-status.dto';
import { CreateTaskDto } from './dto/create-task.dto';
import { FilterTasksDto } from './dto/filter-tasks.dto';
import { RecordTimeDto } from './dto/record-time.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { Task, TaskDocument } from './schemas/task.schema';

const MANAGE_ROLES = [ProjectRole.OWNER, ProjectRole.MANAGER];

@Injectable()
export class TasksService {
  constructor(
    @InjectModel(Task.name) private taskModel: Model<TaskDocument>,
    private readonly membersService: ProjectMembersService,
    private readonly activityService: ActivityService,
    private readonly notificationsService: NotificationsService,
  ) {}

  private async populated(
    taskId: string | Types.ObjectId,
  ): Promise<TaskDocument> {
    const result = await this.taskModel
      .findById(taskId)
      .populate('assignee', 'name email avatarUrl')
      .populate('createdBy', 'name email avatarUrl')
      .populate('project', 'name')
      .lean<TaskDocument>()
      .exec();
    if (!result) throw new NotFoundException('Task not found');
    return result;
  }

  async create(userId: string, dto: CreateTaskDto): Promise<TaskDocument> {
    await this.membersService.assertAccess(dto.projectId, userId, MANAGE_ROLES);

    if (dto.assigneeId) {
      await this.membersService.assertAccess(dto.projectId, dto.assigneeId);
    }

    const task = await this.taskModel.create({
      title: dto.title,
      description: dto.description ?? '',
      project: new Types.ObjectId(dto.projectId),
      createdBy: new Types.ObjectId(userId),
      assignee: dto.assigneeId ? new Types.ObjectId(dto.assigneeId) : null,
      status: dto.status ?? TaskStatus.TODO,
      priority: dto.priority,
      dueDate: dto.dueDate ?? null,
      tags: dto.tags ?? [],
      estimatedMinutes: dto.estimatedMinutes ?? 0,
      workedMinutes: dto.workedMinutes ?? 0,
    });

    await this.activityService.log({
      actorId: userId,
      action: ActivityAction.TASK_CREATED,
      entityType: 'task',
      entityId: String(task._id),
      projectId: dto.projectId,
      metadata: { title: task.title, assigneeId: dto.assigneeId },
    });

    if (dto.assigneeId) {
      await this.notificationsService.notify({
        recipientId: dto.assigneeId,
        actorId: userId,
        type: NotificationType.TASK_ASSIGNED,
        message: `You were assigned: ${task.title}`,
        projectId: dto.projectId,
        taskId: String(task._id),
      });
    }
    return this.populated(task._id);
  }

  async findOne(taskId: string, userId: string): Promise<TaskDocument> {
    const task = await this.populated(taskId);
    const projectId =
      typeof task.project === 'object' && task.project !== null && '_id' in (task.project as object)
        ? String((task.project as { _id: unknown })._id)
        : String(task.project);
    await this.membersService.assertAccess(projectId, userId);
    return task;
  }

  async list(
    userId: string,
    filter: FilterTasksDto,
  ): Promise<PaginatedResult<TaskDocument>> {
    const memberships = await this.membersService.listProjectIdsForUser(userId);
    const projectIds = memberships.map((m) => m.project);
    if (projectIds.length === 0) {
      return {
        items: [],
        total: 0,
        page: filter.page ?? 1,
        limit: filter.limit ?? 20,
        totalPages: 0,
      };
    }

    const where: TaskFilter = {
      project: { $in: projectIds },
    };

    if (filter.projectId) {
      const allowed = projectIds.some((id) => String(id) === filter.projectId);
      if (!allowed) {
        throw new ForbiddenException('No access to this project');
      }
      where.project = new Types.ObjectId(filter.projectId);
    }

    if (filter.assigneeId) {
      where.assignee = new Types.ObjectId(filter.assigneeId);
    }

    if (filter.status) {
      where.status = Array.isArray(filter.status)
        ? { $in: filter.status }
        : filter.status;
    }
    if (filter.priority) {
      where.priority = Array.isArray(filter.priority)
        ? { $in: filter.priority }
        : filter.priority;
    }
    if (filter.dueBefore || filter.dueAfter) {
      where.dueDate = {} as Record<string, Date>;
      if (filter.dueBefore) (where.dueDate as Record<string, Date>).$lte = filter.dueBefore;
      if (filter.dueAfter) (where.dueDate as Record<string, Date>).$gte = filter.dueAfter;
    }
    if (filter.tags?.length) {
      where.tags = { $in: filter.tags };
    }
    if (filter.search) {
      where.$or = [
        { title: { $regex: filter.search, $options: 'i' } },
        { description: { $regex: filter.search, $options: 'i' } },
      ];
    }

    const page = Math.max(1, filter.page ?? 1);
    const limit = Math.min(100, Math.max(1, filter.limit ?? 20));
    const sortBy = filter.sortBy ?? 'createdAt';
    const sortOrder = filter.sortOrder === 'asc' ? 1 : -1;

    const [items, total] = await Promise.all([
      this.taskModel
        .find(where)
        .sort({ [sortBy]: sortOrder })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('assignee', 'name email avatarUrl')
        .populate('project', 'name')
        .lean()
        .exec(),
      this.taskModel.countDocuments(where),
    ]);

    return {
      items: items as TaskDocument[],
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  async update(
    taskId: string,
    userId: string,
    dto: UpdateTaskDto,
  ): Promise<TaskDocument> {
    const existing = await this.taskModel.findById(taskId).exec();
    if (!existing) throw new NotFoundException('Task not found');
    const projectId = String(existing.project);
    await this.membersService.assertAccess(projectId, userId, MANAGE_ROLES);

    if (dto.assigneeId) {
      await this.membersService.assertAccess(projectId, dto.assigneeId);
    }

    const previousAssignee = existing.assignee?.toString();
    const previousStatus = existing.status;

    const patch: Partial<TaskDocument> = {};
    if (dto.title !== undefined) patch.title = dto.title;
    if (dto.description !== undefined) patch.description = dto.description;
    if (dto.priority !== undefined) patch.priority = dto.priority;
    if (dto.tags !== undefined) patch.tags = dto.tags;
    if (dto.dueDate !== undefined) patch.dueDate = dto.dueDate;
    if (dto.assigneeId !== undefined) {
      patch.assignee = dto.assigneeId ? new Types.ObjectId(dto.assigneeId) : null;
    }
    if (dto.status !== undefined) {
      this.assertStatusTransitionAllowed(existing, dto.status, dto);
      patch.status = dto.status;
      if (dto.status === TaskStatus.DONE && !existing.completedAt) {
        patch.completedAt = new Date();
      } else if (dto.status !== TaskStatus.DONE) {
        patch.completedAt = null;
      }
    }
    if (dto.estimatedMinutes !== undefined) {
      patch.estimatedMinutes = dto.estimatedMinutes;
    }
    if (dto.workedMinutes !== undefined) {
      patch.workedMinutes = dto.workedMinutes;
    }

    const saved = await this.taskModel
      .findByIdAndUpdate(taskId, patch, { new: true, runValidators: true })
      .exec();
    if (!saved) throw new NotFoundException('Task not found');

    await this.activityService.log({
      actorId: userId,
      action: ActivityAction.TASK_UPDATED,
      entityType: 'task',
      entityId: taskId,
      projectId,
      metadata: dto as Record<string, unknown>,
    });

    if (
      dto.assigneeId !== undefined &&
      dto.assigneeId &&
      dto.assigneeId !== previousAssignee
    ) {
      await this.notificationsService.notify({
        recipientId: dto.assigneeId,
        actorId: userId,
        type: NotificationType.TASK_ASSIGNED,
        message: `You were assigned: ${saved.title}`,
        projectId,
        taskId,
      });
    }

    if (dto.status === TaskStatus.DONE && previousStatus !== TaskStatus.DONE) {
      await this.notifyCompletion(
        saved.toObject() as TaskDocument,
        userId,
        previousAssignee,
      );
    }

    return this.populated(taskId);
  }

  async assign(
    taskId: string,
    userId: string,
    dto: AssignTaskDto,
  ): Promise<TaskDocument> {
    const existing = await this.taskModel.findById(taskId).exec();
    if (!existing) throw new NotFoundException('Task not found');
    const projectId = String(existing.project);
    await this.membersService.assertAccess(projectId, userId, MANAGE_ROLES);

    if (dto.assigneeId) {
      await this.membersService.assertAccess(projectId, dto.assigneeId);
    }

    const previousAssignee = existing.assignee?.toString();
    existing.assignee = dto.assigneeId ? new Types.ObjectId(dto.assigneeId) : null;
    await existing.save();

    await this.activityService.log({
      actorId: userId,
      action: ActivityAction.TASK_ASSIGNED,
      entityType: 'task',
      entityId: taskId,
      projectId,
      metadata: { assigneeId: dto.assigneeId ?? null },
    });

    if (dto.assigneeId && dto.assigneeId !== previousAssignee) {
      await this.notificationsService.notify({
        recipientId: dto.assigneeId,
        actorId: userId,
        type: NotificationType.TASK_ASSIGNED,
        message: `You were assigned: ${existing.title}`,
        projectId,
        taskId,
      });
    }

    return this.populated(taskId);
  }

  async changeStatus(
    taskId: string,
    userId: string,
    dto: ChangeStatusDto,
  ): Promise<TaskDocument> {
    const existing = await this.taskModel.findById(taskId).exec();
    if (!existing) throw new NotFoundException('Task not found');
    const projectId = String(existing.project);

    const isAssignee =
      existing.assignee && existing.assignee.toString() === userId;
    if (!isAssignee) {
      await this.membersService.assertAccess(projectId, userId, MANAGE_ROLES);
    } else {
      await this.membersService.assertAccess(projectId, userId);
    }

    this.assertStatusTransitionAllowed(existing, dto.status);

    const previousStatus = existing.status;
    const previousAssignee = existing.assignee?.toString();
    existing.status = dto.status;
    if (dto.status === TaskStatus.DONE && !existing.completedAt) {
      existing.completedAt = new Date();
    } else if (dto.status !== TaskStatus.DONE) {
      existing.completedAt = null;
    }
    await existing.save();

    await this.activityService.log({
      actorId: userId,
      action: ActivityAction.TASK_STATUS_CHANGED,
      entityType: 'task',
      entityId: taskId,
      projectId,
      metadata: { status: dto.status, previousStatus },
    });

    if (dto.status === TaskStatus.DONE && previousStatus !== TaskStatus.DONE) {
      await this.notifyCompletion(
        existing.toObject() as TaskDocument,
        userId,
        previousAssignee,
      );
    }

    return this.populated(taskId);
  }

  async recordTime(
    taskId: string,
    userId: string,
    dto: RecordTimeDto,
  ): Promise<TaskDocument> {
    const existing = await this.taskModel.findById(taskId).exec();
    if (!existing) throw new NotFoundException('Task not found');
    if (!existing.assignee || existing.assignee.toString() !== userId) {
      throw new ForbiddenException(
        'Only the assignee can record time on a task',
      );
    }
    if (dto.estimatedMinutes !== undefined) {
      existing.estimatedMinutes = dto.estimatedMinutes;
    }
    if (dto.workedMinutes !== undefined) {
      existing.workedMinutes = dto.workedMinutes;
    }
    await existing.save();

    await this.activityService.log({
      actorId: userId,
      action: ActivityAction.TASK_UPDATED,
      entityType: 'task',
      entityId: taskId,
      projectId: String(existing.project),
      metadata: {
        estimatedMinutes: existing.estimatedMinutes,
        workedMinutes: existing.workedMinutes,
      },
    });

    return this.populated(taskId);
  }

  async remove(taskId: string, userId: string): Promise<{ deleted: true }> {
    const existing = await this.taskModel.findById(taskId).exec();
    if (!existing) throw new NotFoundException('Task not found');
    const projectId = String(existing.project);
    await this.membersService.assertAccess(projectId, userId, MANAGE_ROLES);
    await existing.deleteOne();

    await this.activityService.log({
      actorId: userId,
      action: ActivityAction.TASK_DELETED,
      entityType: 'task',
      entityId: taskId,
      projectId,
      metadata: { title: existing.title },
    });
    return { deleted: true };
  }

  private assertStatusTransitionAllowed(
    existing: TaskDocument,
    newStatus: TaskStatus,
    incomingPatch?: { estimatedMinutes?: number; workedMinutes?: number },
  ) {
    if (existing.status !== TaskStatus.TODO || newStatus === TaskStatus.TODO) {
      return;
    }
    if (newStatus === TaskStatus.CANCELLED) {
      return;
    }
    const est =
      incomingPatch?.estimatedMinutes ?? existing.estimatedMinutes ?? 0;
    const worked =
      incomingPatch?.workedMinutes ?? existing.workedMinutes ?? 0;
    if (est <= 0 || worked <= 0) {
      throw new BadRequestException(
        'Set estimated time and worked time before moving the task out of To Do',
      );
    }
  }

  private async notifyCompletion(
    task: TaskDocument,
    actorId: string,
    previousAssignee?: string,
  ) {
    const recipients = new Set<string>();
    if (task.createdBy) recipients.add(String(task.createdBy));
    if (previousAssignee) recipients.add(previousAssignee);
    recipients.delete(actorId);
    await this.notificationsService.notifyMany(Array.from(recipients), {
      actorId,
      type: NotificationType.TASK_COMPLETED,
      message: `Task completed: ${task.title}`,
      projectId: String(task.project),
      taskId: String(task._id),
    });
  }
}
