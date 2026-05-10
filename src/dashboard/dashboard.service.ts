import { ForbiddenException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { TaskStatus } from '../common/enums/task.enum';
import { ProjectMembersService } from '../project-members/project-members.service';
import { Project, ProjectDocument } from '../projects/schemas/project.schema';
import { Task, TaskDocument } from '../tasks/schemas/task.schema';

@Injectable()
export class DashboardService {
  constructor(
    @InjectModel(Task.name) private taskModel: Model<TaskDocument>,
    @InjectModel(Project.name) private projectModel: Model<ProjectDocument>,
    private readonly membersService: ProjectMembersService,
  ) {}

  async myTasks(userId: string, limit = 50) {
    return this.taskModel
      .find({
        assignee: new Types.ObjectId(userId),
        status: { $ne: TaskStatus.DONE },
      })
      .sort({ dueDate: 1, priority: -1 })
      .limit(limit)
      .populate('project', 'name')
      .lean()
      .exec();
  }

  async overdueTasks(userId: string) {
    const now = new Date();
    return this.taskModel
      .find({
        assignee: new Types.ObjectId(userId),
        status: { $nin: [TaskStatus.DONE, TaskStatus.CANCELLED] },
        dueDate: { $lt: now, $ne: null },
      })
      .sort({ dueDate: 1 })
      .populate('project', 'name')
      .lean()
      .exec();
  }

  async myStats(userId: string) {
    const userObj = new Types.ObjectId(userId);
    const now = new Date();
    const [byStatus, overdueCount, totalAssigned, completedThisWeek] =
      await Promise.all([
        this.taskModel.aggregate([
          { $match: { assignee: userObj } },
          { $group: { _id: '$status', count: { $sum: 1 } } },
        ]),
        this.taskModel.countDocuments({
          assignee: userObj,
          status: { $nin: [TaskStatus.DONE, TaskStatus.CANCELLED] },
          dueDate: { $lt: now, $ne: null },
        }),
        this.taskModel.countDocuments({ assignee: userObj }),
        this.taskModel.countDocuments({
          assignee: userObj,
          status: TaskStatus.DONE,
          completedAt: {
            $gte: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000),
          },
        }),
      ]);

    const statusCounts: Record<string, number> = {};
    for (const status of Object.values(TaskStatus)) statusCounts[status] = 0;
    for (const row of byStatus) statusCounts[row._id] = row.count;

    return {
      totalAssigned,
      overdue: overdueCount,
      completedThisWeek,
      byStatus: statusCounts,
    };
  }

  async projectProgress(projectId: string, userId: string) {
    await this.membersService.assertAccess(projectId, userId);
    const projObj = new Types.ObjectId(projectId);
    const [byStatus, byPriority, byAssignee, total] = await Promise.all([
      this.taskModel.aggregate([
        { $match: { project: projObj } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      this.taskModel.aggregate([
        { $match: { project: projObj } },
        { $group: { _id: '$priority', count: { $sum: 1 } } },
      ]),
      this.taskModel.aggregate([
        { $match: { project: projObj, assignee: { $ne: null } } },
        { $group: { _id: '$assignee', count: { $sum: 1 } } },
        {
          $lookup: {
            from: 'users',
            localField: '_id',
            foreignField: '_id',
            as: 'user',
          },
        },
        { $unwind: '$user' },
        {
          $project: {
            count: 1,
            user: {
              _id: '$user._id',
              name: '$user.name',
              email: '$user.email',
              avatarUrl: '$user.avatarUrl',
            },
          },
        },
      ]),
      this.taskModel.countDocuments({ project: projObj }),
    ]);

    const statusCounts: Record<string, number> = {};
    for (const status of Object.values(TaskStatus)) statusCounts[status] = 0;
    for (const row of byStatus) statusCounts[row._id] = row.count;

    const completed = statusCounts[TaskStatus.DONE] ?? 0;
    const completionPercent =
      total === 0 ? 0 : Math.round((completed / total) * 100);

    return {
      total,
      completed,
      completionPercent,
      byStatus: statusCounts,
      byPriority,
      byAssignee,
    };
  }

  async overview(userId: string) {
    const memberships = await this.membersService.listProjectIdsForUser(userId);
    const projectIds = memberships.map((m) => m.project);
    const userObj = new Types.ObjectId(userId);

    const [projectCount, taskCount, openTaskCount, myOpen, myOverdue] =
      await Promise.all([
        this.projectModel.countDocuments({ _id: { $in: projectIds } }),
        this.taskModel.countDocuments({ project: { $in: projectIds } }),
        this.taskModel.countDocuments({
          project: { $in: projectIds },
          status: { $nin: [TaskStatus.DONE, TaskStatus.CANCELLED] },
        }),
        this.taskModel.countDocuments({
          assignee: userObj,
          status: { $nin: [TaskStatus.DONE, TaskStatus.CANCELLED] },
        }),
        this.taskModel.countDocuments({
          assignee: userObj,
          status: { $nin: [TaskStatus.DONE, TaskStatus.CANCELLED] },
          dueDate: { $lt: new Date(), $ne: null },
        }),
      ]);

    return {
      projects: projectCount,
      tasks: taskCount,
      openTasks: openTaskCount,
      myOpenTasks: myOpen,
      myOverdueTasks: myOverdue,
    };
  }

  async assertProjectAccess(projectId: string, userId: string) {
    if (!Types.ObjectId.isValid(projectId)) {
      throw new ForbiddenException('Invalid project id');
    }
    await this.membersService.assertAccess(projectId, userId);
  }

  async completionByDay(userId: string, days = 14) {
    const memberships = await this.membersService.listProjectIdsForUser(userId);
    const projectIds = memberships.map((m) => m.project);
    const since = new Date();
    since.setHours(0, 0, 0, 0);
    since.setDate(since.getDate() - (days - 1));

    if (projectIds.length === 0) {
      return Array.from({ length: days }, (_, i) => {
        const d = new Date(since);
        d.setDate(d.getDate() + i);
        return { date: d.toISOString().slice(0, 10), completed: 0, created: 0 };
      });
    }

    const [completed, created] = await Promise.all([
      this.taskModel.aggregate([
        {
          $match: {
            project: { $in: projectIds },
            completedAt: { $gte: since },
          },
        },
        {
          $group: {
            _id: {
              $dateToString: { format: '%Y-%m-%d', date: '$completedAt' },
            },
            count: { $sum: 1 },
          },
        },
      ]),
      this.taskModel.aggregate([
        {
          $match: {
            project: { $in: projectIds },
            createdAt: { $gte: since },
          },
        },
        {
          $group: {
            _id: {
              $dateToString: { format: '%Y-%m-%d', date: '$createdAt' },
            },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const completedMap = new Map<string, number>(
      completed.map((r: { _id: string; count: number }) => [r._id, r.count]),
    );
    const createdMap = new Map<string, number>(
      created.map((r: { _id: string; count: number }) => [r._id, r.count]),
    );

    return Array.from({ length: days }, (_, i) => {
      const d = new Date(since);
      d.setDate(d.getDate() + i);
      const key = d.toISOString().slice(0, 10);
      return {
        date: key,
        completed: completedMap.get(key) ?? 0,
        created: createdMap.get(key) ?? 0,
      };
    });
  }
}
